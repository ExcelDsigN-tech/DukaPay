import crypto from 'node:crypto';
import {
  Asset,
  FeeBumpTransaction,
  Networks,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
import { createSorobanRpcServer, getStellarNetworkPassphrase } from '../config/stellar.js';
import { query } from '../db/connection.js';
import { withTransaction } from '../db/transaction.js';
import { AppError } from '../errors/AppError.js';
import logger from '../utils/logger.js';
import { complianceService } from './complianceService.js';
import { sorobanService } from './sorobanService.js';
import { toRemittance } from './remittanceMapper.js';
import { toStroops } from '../money/decimal.js';
import { env } from '../config/env.js';

export type DeliveryMethod = 'wallet' | 'cash_pickup';

export interface CreateRemittancePayload {
  recipientAddress: string;
  amount: number;
  fromCurrency: string;
  toCurrency: string;
  memo?: string;
  senderAddress: string;
  deliveryMethod?: DeliveryMethod;
  recipientRegion?: string;
}

export type RemittanceStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface Remittance {
  id: string;
  senderId: string;
  recipientAddress: string;
  amount: number;
  fromCurrency: string;
  toCurrency: string;
  memo?: string;
  deliveryMethod?: DeliveryMethod;
  agentAddress?: string | null;
  recipientRegion?: string | null;
  status: RemittanceStatus;
  transactionHash?: string;
  xdr?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Validates a Stellar public key format
 */
function isValidStellarAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  if (address.length !== 56 || !address.startsWith('G')) return false;
  return /^G[A-Z2-7]{55}$/.test(address);
}

const normalizeCurrency = (currency: string): string => currency.trim().toUpperCase();

const getCurrencyAsset = (currency: string): Asset => {
  const normalized = normalizeCurrency(currency);

  if (normalized === 'XLM') {
    return Asset.native();
  }

  const tokenIssuers: Record<string, string | undefined> = {
    USDC: env.STELLAR_USDC_ISSUER,
    EURC: env.STELLAR_EURC_ISSUER,
    PHP: env.STELLAR_PHP_ISSUER,
  };

  const issuer = tokenIssuers[normalized];
  if (!issuer) {
    throw AppError.badRequest(`Unsupported currency: ${currency}`);
  }

  if (!isValidStellarAddress(issuer)) {
    throw AppError.badRequest(
      `Unsupported currency: ${currency} (issuer is not configured correctly)`,
    );
  }

  return new Asset(normalized, issuer);
};

export const remittanceService = {
  /**
   * Picks an active agent in `region` whose vault headroom
   * (`max_float - float_balance`) covers `amountStroops`.
   * Throws 400 before payment if no agent qualifies.
   */
  async selectEligibleCashPickupAgent(region: string, amountStroops: bigint): Promise<string> {
    const trimmedRegion = region.trim();
    if (!trimmedRegion) {
      throw AppError.badRequest('Recipient region is required for cash pickup');
    }

    const result = await query(
      `SELECT agent_address
       FROM agent_vaults
       WHERE is_active = true
         AND LOWER(region) = LOWER($1)
       ORDER BY agent_address ASC`,
      [trimmedRegion],
    );

    const candidateAddresses = result.rows
      .map((row) => row.agent_address)
      .filter((addr): addr is string => typeof addr === 'string' && addr.length > 0);

    if (candidateAddresses.length === 0) {
      throw AppError.badRequest(
        `No eligible cash pickup agent with sufficient headroom is available in region "${trimmedRegion}"`,
      );
    }

    const invariants = await sorobanService.checkAgentVaultInvariants(candidateAddresses);
    const eligible = invariants
      .map((entry) => ({
        agentPublicKey: entry.agentPublicKey,
        holds: entry.holds,
        headroomStroops: entry.maxAllowedStroops - entry.floatStroops,
      }))
      .filter((entry) => entry.holds && entry.headroomStroops >= amountStroops)
      .sort((a, b) => {
        if (b.headroomStroops !== a.headroomStroops) {
          return b.headroomStroops > a.headroomStroops ? 1 : -1;
        }
        return a.agentPublicKey.localeCompare(b.agentPublicKey);
      });

    const selected = eligible[0]?.agentPublicKey;
    if (!selected) {
      throw AppError.badRequest(
        `No eligible cash pickup agent with sufficient headroom is available in region "${trimmedRegion}"`,
      );
    }

    return selected;
  },

  /**
   * Create a new remittance record and generate XDR
   */
  async createRemittance(payload: CreateRemittancePayload): Promise<Remittance> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const deliveryMethod: DeliveryMethod = payload.deliveryMethod ?? 'wallet';

    // Validate before opening a DB transaction; avoids holding a connection
    // while doing synchronous checks.
    if (!isValidStellarAddress(payload.recipientAddress)) {
      throw AppError.badRequest(
        'Invalid Stellar recipient address (must be 56 chars, start with G)',
      );
    }

    if (!isValidStellarAddress(payload.senderAddress)) {
      throw AppError.badRequest('Invalid Stellar sender address (must be 56 chars, start with G)');
    }

    const paymentAsset = getCurrencyAsset(payload.fromCurrency);
    const normalizedFromCurrency = normalizeCurrency(payload.fromCurrency);
    const normalizedToCurrency = normalizeCurrency(payload.toCurrency);

    let agentAddress: string | null = null;
    let recipientRegion: string | null = null;
    let paymentDestination = payload.recipientAddress;

    if (deliveryMethod === 'cash_pickup') {
      recipientRegion = payload.recipientRegion?.trim() ?? '';
      if (!recipientRegion) {
        throw AppError.badRequest('Recipient region is required for cash pickup');
      }
      const amountStroops = toStroops(String(payload.amount));
      agentAddress = await this.selectEligibleCashPickupAgent(recipientRegion, amountStroops);
      paymentDestination = agentAddress;
    }

    const monitoring = await complianceService.monitorTransaction({
      subjectId: payload.senderAddress,
      recipientAddress: payload.recipientAddress,
      amount: payload.amount,
      transactionReference: id,
    });
    if (!monitoring.allowed) {
      throw AppError.forbidden('Transaction requires compliance review');
    }

    try {
      const networkPassphrase = getStellarNetworkPassphrase();
      const server = createSorobanRpcServer();

      // Load the real sender account so the returned XDR carries the current
      // on-chain sequence number. Wallets sign this exact transaction and do
      // not repair a stale sequence during signing.
      const sourceAccount = await server.getAccount(payload.senderAddress);

      const transaction = new TransactionBuilder(sourceAccount, {
        fee: '100',
        networkPassphrase: networkPassphrase || Networks.TESTNET,
      })
        .addOperation(
          Operation.payment({
            destination: paymentDestination,
            asset: paymentAsset,
            amount: payload.amount.toString(),
          }),
        )
        .setTimeout(30)
        .build();

      const xdr = transaction.toXDR();

      // Wrap all DB writes in a transaction so a partial failure cannot leave
      // the database in an inconsistent half-written state.
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO remittances
           (id, sender_id, recipient_address, amount, from_currency, to_currency, memo, delivery_method, agent_address, recipient_region, status, xdr, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           RETURNING *`,
          [
            id,
            payload.senderAddress,
            payload.recipientAddress,
            payload.amount,
            normalizedFromCurrency,
            normalizedToCurrency,
            payload.memo || null,
            deliveryMethod,
            agentAddress,
            recipientRegion,
            'pending',
            xdr,
            now,
            now,
          ],
        );

        if (!result.rows[0]) {
          throw AppError.internal('Failed to create remittance record');
        }

        return toRemittance(result.rows[0]);
      });
    } catch (error) {
      logger.withContext().error('Error creating remittance:', error);

      if (error instanceof AppError) throw error;

      throw AppError.internal('Failed to create remittance');
    }
  },

  async getRemittances(
    userId: string,
    limit: number = 20,
    cursor: string | null = null,
    status?: string,
    from?: string,
    to?: string,
    q?: string,
  ): Promise<{
    remittances: Remittance[];
    total: number;
    nextCursor: string | null;
  }> {
    try {
      let whereClause = 'sender_id = $1';
      const params: (string | number)[] = [userId];
      let paramIndex = 2;

      if (status) {
        whereClause += ` AND status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
      }

      if (from) {
        const fromDate = new Date(from);
        if (Number.isNaN(fromDate.getTime())) {
          throw AppError.badRequest("Invalid 'from' date format");
        }
        whereClause += ` AND created_at >= $${paramIndex}`;
        params.push(fromDate.toISOString());
        paramIndex++;
      }

      if (to) {
        const toDate = new Date(to);
        if (Number.isNaN(toDate.getTime())) {
          throw AppError.badRequest("Invalid 'to' date format");
        }
        whereClause += ` AND created_at <= $${paramIndex}`;
        params.push(toDate.toISOString());
        paramIndex++;
      }

      if (q) {
        const searchTerm = `%${q}%`;
        whereClause += ` AND (recipient_address ILIKE $${paramIndex} OR memo ILIKE $${paramIndex + 1})`;
        params.push(searchTerm, searchTerm);
        paramIndex += 2;
      }

      const cursorValue = cursor ? new Date(cursor) : null;
      if (cursor && (!cursorValue || Number.isNaN(cursorValue.getTime()))) {
        throw AppError.badRequest('Invalid cursor');
      }

      if (cursorValue) {
        whereClause += ` AND created_at < $${paramIndex}`;
        params.push(cursorValue.toISOString());
        paramIndex++;
      }

      const result = await query(
        `SELECT * FROM remittances 
         WHERE ${whereClause}
         ORDER BY created_at DESC, id DESC
         LIMIT $${paramIndex}`,
        [...params, limit + 1],
      );

      const countResult = await query(
        `SELECT COUNT(*) as total FROM remittances WHERE ${whereClause}`,
        params,
      );

      const hasNext = result.rows.length > limit;
      const trimmed = hasNext ? result.rows.slice(0, limit) : result.rows;

      const remittances = trimmed.map(toRemittance);

      const lastRemittance =
        remittances.length > 0 ? remittances[remittances.length - 1] : undefined;
      const nextCursor = hasNext && lastRemittance ? lastRemittance.createdAt : null;

      return {
        remittances,
        total: parseInt(countResult.rows[0]?.total || '0', 10),
        nextCursor,
      };
    } catch (error) {
      logger.withContext().error('Error fetching remittances:', error);

      if (error instanceof AppError) {
        throw error;
      }

      throw AppError.internal('Failed to fetch remittances');
    }
  },

  async getRemittance(id: string): Promise<Remittance> {
    try {
      const result = await query('SELECT * FROM remittances WHERE id = $1', [id]);

      if (!result.rows[0]) throw AppError.notFound('Remittance not found');

      return toRemittance(result.rows[0]);
    } catch (error) {
      logger.withContext().error('Error fetching remittance:', error);

      if (error instanceof AppError) {
        throw error;
      }

      throw AppError.internal('Failed to fetch remittance');
    }
  },

  /**
   * Transition a remittance to `status`.
   *
   * When `expectedStatus` is given the UPDATE only applies if the row is
   * currently in one of those states; otherwise it throws a 409 and leaves the
   * row untouched. An existing `transaction_hash` is never cleared.
   */
  async updateRemittanceStatus(
    id: string,
    status: 'processing' | 'completed' | 'failed',
    transactionHash?: string,
    errorMessage?: string,
    expectedStatus?: RemittanceStatus | RemittanceStatus[],
  ): Promise<Remittance> {
    try {
      const params: unknown[] = [
        status,
        transactionHash || null,
        errorMessage || null,
        new Date().toISOString(),
        id,
      ];
      let stateGuard = '';
      if (expectedStatus !== undefined) {
        params.push(Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus]);
        stateGuard = ` AND status = ANY($${params.length})`;
      }

      const result = await query(
        `UPDATE remittances 
         SET status = $1, transaction_hash = COALESCE($2, transaction_hash),
             error_message = $3, updated_at = $4
         WHERE id = $5${stateGuard}
         RETURNING *`,
        params,
      );

      if (!result.rows[0]) {
        if (expectedStatus !== undefined) {
          const existing = await query('SELECT status FROM remittances WHERE id = $1', [id]);
          if (existing.rows[0]) {
            throw AppError.conflict(
              `Remittance is ${existing.rows[0].status}; cannot transition to ${status}`,
            );
          }
        }
        throw AppError.notFound('Remittance not found');
      }

      return toRemittance(result.rows[0]);
    } catch (error) {
      logger.withContext().error('Error updating remittance:', error);

      if (error instanceof AppError) {
        throw error;
      }

      throw AppError.internal('Failed to update remittance');
    }
  },

  /**
   * Ensure a signed XDR is the payment this remittance describes: a single
   * payment from the sender to the recipient for the exact amount and asset.
   * Throws 400 otherwise.
   */
  validateSignedXdr(remittance: Remittance, signedXdr: string): void {
    const networkPassphrase = getStellarNetworkPassphrase() || Networks.TESTNET;

    let tx;
    try {
      tx = TransactionBuilder.fromXDR(signedXdr, networkPassphrase);
    } catch {
      throw AppError.badRequest(
        'signedXdr is not a valid transaction envelope',
        undefined,
        'signedXdr',
      );
    }
    if (tx instanceof FeeBumpTransaction) {
      tx = tx.innerTransaction;
    }

    const mismatch = (detail: string) =>
      AppError.badRequest(`signedXdr does not match remittance: ${detail}`, undefined, 'signedXdr');

    if (tx.operations.length !== 1 || tx.operations[0]?.type !== 'payment') {
      throw mismatch('expected exactly one payment operation');
    }
    const op = tx.operations[0] as Operation.Payment;

    const source = op.source ?? tx.source;
    if (source !== remittance.senderId) {
      throw mismatch('source account');
    }
    const expectedDestination =
      remittance.deliveryMethod === 'cash_pickup'
        ? remittance.agentAddress
        : remittance.recipientAddress;
    if (!expectedDestination || op.destination !== expectedDestination) {
      throw mismatch('destination');
    }
    if (Number(op.amount).toFixed(7) !== Number(remittance.amount).toFixed(7)) {
      throw mismatch('amount');
    }
    if (!op.asset.equals(getCurrencyAsset(remittance.fromCurrency))) {
      throw mismatch('asset');
    }
  },
};
