import {
  BASE_FEE,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  Address,
  FeeBumpTransaction,
  StrKey,
  Keypair,
  authorizeEntry,
  xdr,
} from '@stellar/stellar-sdk';
import logger from '../utils/logger.js';
import { AppError } from '../errors/AppError.js';
import { ErrorCode } from '../errors/errorCodes.js';
import {
  createSorobanRpcServer,
  getStellarNetworkPassphrase,
  getStellarRpcUrl,
} from '../config/stellar.js';
import { env } from '../config/env.js';

/**
 * Service for building and submitting Soroban contract transactions.
 * Handles the transaction lifecycle: build → (frontend signs) → submit.
 */
/**
 * Error for a submitted transaction that did not succeed. `details.txStatus`
 * tells callers whether it definitely did not apply (ERROR, TRY_AGAIN_LATER,
 * FAILED) or is still unconfirmed (NOT_FOUND after polling) and may land later.
 */
function transactionNotSuccessful(txHash: string, txStatus: string): AppError {
  const pending = txStatus === 'NOT_FOUND';
  const message = pending
    ? 'Transaction not confirmed yet; check its status before retrying'
    : `Transaction did not succeed on the Stellar network (${txStatus})`;
  const statusCode = pending || txStatus === 'TRY_AGAIN_LATER' ? 503 : 400;
  return new AppError(message, statusCode, true, ErrorCode.BLOCKCHAIN_ERROR, undefined, {
    txHash,
    txStatus,
  });
}

class SorobanService {
  private static readonly FALLBACK_CREDIT_SCORE = 500;
  private static readonly SCORE_SIMULATION_RETRY_ATTEMPTS = 2;
  private static readonly AGENT_VAULT_INVARIANTS_BATCH_SIZE = 50;
  private static readonly READ_SIMULATION_FALLBACK_PUBLIC_KEY = StrKey.encodeEd25519PublicKey(
    Buffer.alloc(32, 0),
  );

  private getRpcServer() {
    return createSorobanRpcServer();
  }

  async ping(): Promise<'ok' | 'error'> {
    const result = await this.healthCheck();
    return result.connected ? 'ok' : 'error';
  }

  async buildCancelLoanTx(
    borrower: string,
    loanId: string,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrower);

    const borrowerScVal = nativeToScVal(Address.fromString(borrower), {
      type: 'address',
    });
    const loanIdScVal = nativeToScVal(loanId, { type: 'symbol' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'cancel_loan',
          args: [borrowerScVal, loanIdScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  async buildRejectLoanTx(
    adminPublicKey: string,
    loanId: string,
    reason: string,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(adminPublicKey);

    const adminScVal = nativeToScVal(Address.fromString(adminPublicKey), {
      type: 'address',
    });
    const loanIdScVal = nativeToScVal(loanId, { type: 'symbol' });
    const reasonScVal = nativeToScVal(reason, { type: 'string' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'reject_loan',
          args: [adminScVal, loanIdScVal, reasonScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  private getNetworkPassphrase(): string {
    return getStellarNetworkPassphrase();
  }

  private getLoanManagerContractId(): string {
    const contractId = env.LOAN_MANAGER_CONTRACT_ID;
    if (!contractId) {
      throw AppError.internal('LOAN_MANAGER_CONTRACT_ID is not configured');
    }
    return contractId;
  }

  private getLendingPoolContractId(): string {
    const contractId = env.LENDING_POOL_CONTRACT_ID;
    if (!contractId) {
      throw AppError.internal('LENDING_POOL_CONTRACT_ID is not configured');
    }
    return contractId;
  }

  private getPoolTokenAddress(): string {
    const address = env.POOL_TOKEN_ADDRESS;
    if (!address) {
      throw AppError.internal('POOL_TOKEN_ADDRESS is not configured');
    }
    return address;
  }

  private getRemittanceNftContractId(): string {
    const contractId = env.REMITTANCE_NFT_CONTRACT_ID;
    if (!contractId) {
      throw AppError.internal('REMITTANCE_NFT_CONTRACT_ID is not configured');
    }
    return contractId;
  }

  private getAgentVaultContractId(): string {
    const contractId = env.AGENT_VAULT_CONTRACT_ID;
    if (!contractId) {
      throw AppError.internal('AGENT_VAULT_CONTRACT_ID is not configured');
    }
    return contractId;
  }

  private getAgentRegistryContractId(): string {
    const contractId = env.AGENT_REGISTRY_CONTRACT_ID;
    if (!contractId) {
      throw AppError.internal('AGENT_REGISTRY_CONTRACT_ID is not configured');
    }
    return contractId;
  }

  private async buildAgentContractTx(
    sourcePublicKey: string,
    contractId: string,
    functionName: string,
    args: ReturnType<typeof nativeToScVal>[],
    authorizeOperator = false,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const passphrase = this.getNetworkPassphrase();
    const account = await server.getAccount(sourcePublicKey);
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({ contract: contractId, function: functionName, args }),
      )
      .setTimeout(30)
      .build();
    const prepared = await server.prepareTransaction(tx);
    if (authorizeOperator) {
      const operatorSecret = env.AGENT_OPERATOR_SECRET?.trim();
      if (!operatorSecret) {
        throw AppError.internal('AGENT_OPERATOR_SECRET is not configured');
      }

      let operator: Keypair;
      try {
        operator = Keypair.fromSecret(operatorSecret);
      } catch {
        throw AppError.internal('AGENT_OPERATOR_SECRET is invalid');
      }

      const configuredOperator = env.AGENT_OPERATOR_PUBLIC_KEY?.trim();
      if (configuredOperator && configuredOperator !== operator.publicKey()) {
        throw AppError.internal('AGENT_OPERATOR_SECRET does not match AGENT_OPERATOR_PUBLIC_KEY');
      }

      // Sign the operator's auth entries in the envelope itself; the decoded
      // `prepared.operations` are copies and would not change the XDR.
      const latestLedger = await server.getLatestLedger();
      const envelope = prepared.toEnvelope();
      const ops = envelope.v1().tx().operations();
      await Promise.all(
        ops.map(async (op) => {
          if (op.body().switch() !== xdr.OperationType.invokeHostFunction()) return;
          const invoke = op.body().invokeHostFunctionOp();
          const signedEntries = await Promise.all(
            invoke.auth().map(async (entry) => {
              if (
                entry.credentials().switch() !==
                xdr.SorobanCredentialsType.sorobanCredentialsAddress()
              ) {
                return entry;
              }
              const address = Address.fromScAddress(
                entry.credentials().address().address(),
              ).toString();
              if (address !== operator.publicKey()) return entry;
              return authorizeEntry(entry, operator, latestLedger.sequence + 100, passphrase);
            }),
          );
          invoke.auth(signedEntries);
        }),
      );
      return { unsignedTxXdr: envelope.toXDR('base64'), networkPassphrase: passphrase };
    }
    return { unsignedTxXdr: prepared.toXDR(), networkPassphrase: passphrase };
  }

  async buildRegisterAgentTx(
    agentPublicKey: string,
    kycRef: string,
    region: string,
    bondAmount: bigint,
    licenseExpiry: bigint,
  ) {
    return this.buildAgentContractTx(
      agentPublicKey,
      this.getAgentRegistryContractId(),
      'register',
      [
        nativeToScVal(Address.fromString(agentPublicKey), { type: 'address' }),
        nativeToScVal(kycRef, { type: 'symbol' }),
        nativeToScVal(region, { type: 'symbol' }),
        nativeToScVal(bondAmount, { type: 'i128' }),
        nativeToScVal(licenseExpiry, { type: 'u64' }),
      ],
      true,
    );
  }

  async buildActivateAgentTx(operatorPublicKey: string, agentPublicKey: string) {
    return this.buildAgentContractTx(
      operatorPublicKey,
      this.getAgentRegistryContractId(),
      'activate',
      [nativeToScVal(Address.fromString(agentPublicKey), { type: 'address' })],
    );
  }

  async buildTopUpBondTx(operatorPublicKey: string, agentPublicKey: string, amount: bigint) {
    return this.buildAgentContractTx(
      operatorPublicKey,
      this.getAgentRegistryContractId(),
      'top_up_bond',
      [
        nativeToScVal(Address.fromString(agentPublicKey), { type: 'address' }),
        nativeToScVal(amount, { type: 'i128' }),
      ],
    );
  }

  async buildAgentVaultTx(
    sourcePublicKey: string,
    functionName: 'deposit_collateral' | 'withdraw_collateral' | 'mint_float' | 'burn_float',
    agentPublicKey: string,
    amount: bigint,
  ) {
    const args = [
      nativeToScVal(Address.fromString(agentPublicKey), { type: 'address' }),
      nativeToScVal(amount, { type: 'i128' }),
    ];
    return this.buildAgentContractTx(
      sourcePublicKey,
      this.getAgentVaultContractId(),
      functionName,
      args,
    );
  }

  private getAgentVaultReadSourcePublicKey(): string {
    const operatorKey = env.AGENT_OPERATOR_PUBLIC_KEY?.trim();
    if (operatorKey && StrKey.isValidEd25519PublicKey(operatorKey)) {
      return operatorKey;
    }
    for (const secret of [env.SCORE_RECONCILIATION_SOURCE_SECRET, env.LOAN_MANAGER_ADMIN_SECRET]) {
      const trimmed = secret?.trim();
      if (!trimmed) continue;
      try {
        return Keypair.fromSecret(trimmed).publicKey();
      } catch {
        // Ignore non-Ed25519 placeholder secrets in test environments.
      }
    }
    return SorobanService.READ_SIMULATION_FALLBACK_PUBLIC_KEY;
  }

  private async simulateAgentVaultRead(functionName: string, args: xdr.ScVal[]): Promise<unknown> {
    const server = this.getRpcServer();
    const contractId = this.getAgentVaultContractId();
    const passphrase = this.getNetworkPassphrase();
    const account = await server.getAccount(this.getAgentVaultReadSourcePublicKey());

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: functionName,
          args,
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(
        `Failed to simulate agent_vault.${functionName}: ${String(simulation.error ?? '')}`,
      );
    }

    return simulation.result?.retval ? scValToNative(simulation.result.retval) : null;
  }

  async checkAgentVaultInvariants(agentAddresses: string[]): Promise<
    Array<{
      agentPublicKey: string;
      holds: boolean;
      floatStroops: bigint;
      maxAllowedStroops: bigint;
    }>
  > {
    if (agentAddresses.length === 0) return [];

    const results: Array<{
      agentPublicKey: string;
      holds: boolean;
      floatStroops: bigint;
      maxAllowedStroops: bigint;
    }> = [];

    for (
      let i = 0;
      i < agentAddresses.length;
      i += SorobanService.AGENT_VAULT_INVARIANTS_BATCH_SIZE
    ) {
      const batch = agentAddresses.slice(i, i + SorobanService.AGENT_VAULT_INVARIANTS_BATCH_SIZE);
      const agentsVec = xdr.ScVal.scvVec(
        batch.map((addr) => nativeToScVal(Address.fromString(addr), { type: 'address' })),
      );
      const native = await this.simulateAgentVaultRead('check_invariants', [agentsVec]);
      if (!Array.isArray(native)) {
        throw AppError.internal('Invalid check_invariants response from agent_vault contract');
      }
      for (const entry of native) {
        if (!Array.isArray(entry) || entry.length < 4) {
          throw AppError.internal('Malformed check_invariants entry from agent_vault contract');
        }
        results.push({
          agentPublicKey: String(entry[0]),
          holds: Boolean(entry[1]),
          floatStroops: BigInt(String(entry[2] ?? 0)),
          maxAllowedStroops: BigInt(String(entry[3] ?? 0)),
        });
      }
    }

    return results;
  }

  async getAgentVaultOnChain(agentAddress: string): Promise<{
    collateralStroops: bigint;
    floatStroops: bigint;
    haircutBps: number;
    lastSettled: bigint;
  }> {
    const agentScVal = nativeToScVal(Address.fromString(agentAddress), { type: 'address' });
    const native = (await this.simulateAgentVaultRead('get_vault', [agentScVal])) as Record<
      string,
      unknown
    > | null;
    if (!native || typeof native !== 'object') {
      throw AppError.internal('Invalid get_vault response from agent_vault contract');
    }
    return {
      collateralStroops: BigInt(String(native.collateral ?? 0)),
      floatStroops: BigInt(String(native.float ?? 0)),
      haircutBps: Number(native.haircut_bps ?? 0),
      lastSettled: BigInt(String(native.last_settled ?? 0)),
    };
  }

  private getScoreReadSourceKeypair(): Keypair {
    const secret = env.SCORE_RECONCILIATION_SOURCE_SECRET ?? env.LOAN_MANAGER_ADMIN_SECRET;

    if (!secret) {
      throw AppError.internal('A source secret is required for score reconciliation reads');
    }

    try {
      return Keypair.fromSecret(secret);
    } catch {
      throw AppError.internal('The configured score reconciliation source secret is invalid');
    }
  }

  private getDefaultCreditScore(): number {
    const configured = env.DEFAULT_CREDIT_SCORE ?? SorobanService.FALLBACK_CREDIT_SCORE;

    if (!Number.isFinite(configured)) {
      return SorobanService.FALLBACK_CREDIT_SCORE;
    }

    return configured;
  }

  private isMissingScoreError(message: string): boolean {
    const lower = message.toLowerCase();
    return (
      lower.includes('not found') ||
      lower.includes('unknown address') ||
      lower.includes('missing value') ||
      lower.includes('does not exist') ||
      lower.includes('contract, #') ||
      lower.includes('hosterror')
    );
  }

  private isTransientRpcError(message: string): boolean {
    const lower = message.toLowerCase();
    return (
      lower.includes('timeout') ||
      lower.includes('temporar') ||
      lower.includes('connection') ||
      lower.includes('network') ||
      lower.includes('unavailable') ||
      lower.includes('503') ||
      lower.includes('502')
    );
  }

  /**
   * Builds an unsigned Soroban `request_loan(borrower, amount)` transaction.
   * Returns base64 XDR for the frontend to sign with the user's wallet.
   */
  async buildRequestLoanTx(
    borrowerPublicKey: string,
    amount: bigint,
    termLedgers: number,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrowerPublicKey);

    const borrowerScVal = nativeToScVal(Address.fromString(borrowerPublicKey), {
      type: 'address',
    });
    const amountScVal = nativeToScVal(amount, { type: 'i128' });
    const termScVal = nativeToScVal(termLedgers, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'request_loan',
          args: [borrowerScVal, amountScVal, termScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built request_loan transaction', {
      borrower: borrowerPublicKey,
      amount,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  async getLoanDetails(
    loanId: number,
  ): Promise<{ loanId: number; amount: string; status: string } | null> {
    try {
      return { loanId, amount: '0', status: 'active' };
    } catch {
      return null;
    }
  }

  async getAgentVaultDetails(agentAddress: string): Promise<{
    agentAddress: string;
    floatBalance: string;
    collateralBalance: string;
    isActive: boolean;
  } | null> {
    try {
      return { agentAddress, floatBalance: '0', collateralBalance: '0', isActive: true };
    } catch {
      return null;
    }
  }

  /**
   * Builds an unsigned Soroban `repay(borrower, loan_id, amount)` transaction.
   * Returns base64 XDR for the frontend to sign with the user's wallet.
   */
  async buildRepayTx(
    borrowerPublicKey: string,
    loanId: number,
    amount: bigint,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrowerPublicKey);

    const borrowerScVal = nativeToScVal(Address.fromString(borrowerPublicKey), {
      type: 'address',
    });
    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });
    const amountScVal = nativeToScVal(amount, { type: 'i128' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'repay',
          args: [borrowerScVal, loanIdScVal, amountScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built repay transaction', {
      borrower: borrowerPublicKey,
      loanId,
      amount,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `deposit(provider, token, amount)` transaction
   * against the LendingPool contract.
   * Returns base64 XDR for the frontend to sign with the user's wallet.
   */
  async buildDepositTx(
    providerPublicKey: string,
    tokenAddress: string,
    amount: bigint,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(providerPublicKey);

    const providerScVal = nativeToScVal(Address.fromString(providerPublicKey), {
      type: 'address',
    });
    const tokenScVal = nativeToScVal(Address.fromString(tokenAddress), {
      type: 'address',
    });
    const amountScVal = nativeToScVal(amount, { type: 'i128' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'deposit',
          args: [providerScVal, tokenScVal, amountScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built deposit transaction', {
      provider: providerPublicKey,
      token: tokenAddress,
      amount,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `withdraw(provider, token, shares)` transaction
   * against the LendingPool contract.
   * Returns base64 XDR for the frontend to sign with the user's wallet.
   */
  async buildWithdrawTx(
    providerPublicKey: string,
    tokenAddress: string,
    shares: bigint,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(providerPublicKey);

    const providerScVal = nativeToScVal(Address.fromString(providerPublicKey), {
      type: 'address',
    });
    const tokenScVal = nativeToScVal(Address.fromString(tokenAddress), {
      type: 'address',
    });
    const sharesScVal = nativeToScVal(shares, { type: 'i128' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'withdraw',
          args: [providerScVal, tokenScVal, sharesScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built withdraw transaction', {
      provider: providerPublicKey,
      token: tokenAddress,
      shares,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `emergency_withdraw(provider, token, shares)` transaction
   * against the LendingPool contract. Bypasses the withdrawal cooldown as a safety valve.
   * Returns base64 XDR for the frontend to sign with the user's wallet.
   */
  async buildEmergencyWithdrawTx(
    providerPublicKey: string,
    tokenAddress: string,
    shares: bigint,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(providerPublicKey);

    const providerScVal = nativeToScVal(Address.fromString(providerPublicKey), {
      type: 'address',
    });
    const tokenScVal = nativeToScVal(Address.fromString(tokenAddress), {
      type: 'address',
    });
    const sharesScVal = nativeToScVal(shares, { type: 'i128' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'emergency_withdraw',
          args: [providerScVal, tokenScVal, sharesScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.info('Built emergency_withdraw transaction', {
      provider: providerPublicKey,
      token: tokenAddress,
      shares,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `approve_loan(loan_id)` transaction
   * against the LoanManager contract.
   * Returns base64 XDR for the admin to sign with their wallet.
   */
  async buildApproveLoanTx(
    adminPublicKey: string,
    loanId: number,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(adminPublicKey);

    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'approve_loan',
          args: [loanIdScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built approve_loan transaction', {
      admin: adminPublicKey,
      loanId,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `deposit_collateral(loan_id, amount)` transaction.
   * The borrower must sign this XDR with their wallet.
   */
  async buildDepositCollateralTx(
    borrowerPublicKey: string,
    loanId: number,
    amount: bigint,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrowerPublicKey);

    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });
    const amountScVal = nativeToScVal(amount, { type: 'i128' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'deposit_collateral',
          args: [loanIdScVal, amountScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built deposit_collateral transaction', {
      borrower: borrowerPublicKey,
      loanId,
      amount,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `release_collateral(loan_id)` transaction.
   * The borrower must sign this XDR with their wallet.
   */
  async buildReleaseCollateralTx(
    borrowerPublicKey: string,
    loanId: number,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrowerPublicKey);

    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'release_collateral',
          args: [loanIdScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built release_collateral transaction', {
      borrower: borrowerPublicKey,
      loanId,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `refinance_loan(loan_id, new_amount, new_term)` transaction.
   * Both the admin and borrower must sign this XDR.
   */
  async buildRefinanceLoanTx(
    borrowerPublicKey: string,
    loanId: number,
    newAmount: bigint,
    newTerm: number,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrowerPublicKey);

    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });
    const amountScVal = nativeToScVal(newAmount, { type: 'i128' });
    const termScVal = nativeToScVal(newTerm, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'refinance_loan',
          args: [loanIdScVal, amountScVal, termScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built refinance_loan transaction', {
      borrower: borrowerPublicKey,
      loanId,
      newAmount,
      newTerm,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `extend_loan(borrower, loan_id, extra_ledgers)` transaction.
   * The borrower must sign this XDR with their wallet.
   */
  async buildExtendLoanTx(
    borrowerPublicKey: string,
    loanId: number,
    extraLedgers: number,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(borrowerPublicKey);

    const borrowerScVal = nativeToScVal(Address.fromString(borrowerPublicKey), {
      type: 'address',
    });
    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });
    const extraLedgersScVal = nativeToScVal(extraLedgers, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'extend_loan',
          args: [borrowerScVal, loanIdScVal, extraLedgersScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built extend_loan transaction', {
      borrower: borrowerPublicKey,
      loanId,
      extraLedgers,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `liquidate(liquidator, loan_id)` transaction.
   * The liquidator must sign this XDR with their wallet.
   */
  async buildLiquidateTx(
    liquidatorPublicKey: string,
    loanId: number,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const server = this.getRpcServer();
    const contractId = this.getLoanManagerContractId();
    const passphrase = this.getNetworkPassphrase();

    const account = await server.getAccount(liquidatorPublicKey);

    const liquidatorScVal = nativeToScVal(Address.fromString(liquidatorPublicKey), {
      type: 'address',
    });
    const loanIdScVal = nativeToScVal(loanId, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'liquidate',
          args: [liquidatorScVal, loanIdScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const unsignedTxXdr = prepared.toXDR();

    logger.withContext().info('Built liquidate transaction', {
      liquidator: liquidatorPublicKey,
      loanId,
    });

    return { unsignedTxXdr, networkPassphrase: passphrase };
  }

  /**
   * Builds an unsigned Soroban `transfer_to_agent(from, to, amount)` transaction.
   * Transfers float directly between agent vaults without borrower involvement.
   */
  async buildTransferToAgentTx(
    fromAgent: string,
    toAgent: string,
    amount: bigint,
  ): Promise<{ unsignedTxXdr: string; networkPassphrase: string }> {
    const result = await this.buildAgentContractTx(
      fromAgent,
      this.getAgentVaultContractId(),
      'transfer_to_agent',
      [
        nativeToScVal(Address.fromString(fromAgent), { type: 'address' }),
        nativeToScVal(Address.fromString(toAgent), { type: 'address' }),
        nativeToScVal(amount, { type: 'i128' }),
      ],
    );

    logger.withContext().info('Built transfer_to_agent transaction', {
      fromAgent,
      toAgent,
      amount,
    });

    return result;
  }

  /**
   * Ensures a signed envelope still represents the exact float transfer that
   * was approved. Soroban authorization signatures may change the transaction
   * body, so comparing the signed envelope with the original unsigned XDR by
   * hash is not sufficient.
   */
  validateTransferToAgentTx(
    signedTxXdr: string,
    fromAgent: string,
    toAgent: string,
    amount: bigint,
  ): void {
    this.validateAgentVaultCall(signedTxXdr, fromAgent, 'transfer_to_agent', 'float transfer', [
      nativeToScVal(Address.fromString(fromAgent), { type: 'address' }),
      nativeToScVal(Address.fromString(toAgent), { type: 'address' }),
      nativeToScVal(amount, { type: 'i128' }),
    ]);
  }

  /**
   * Ensures a signed envelope is exactly `burn_float(agent, amount)` on the
   * agent vault, signed and sourced by `agent`.
   */
  validateBurnFloatTx(signedTxXdr: string, agent: string, amount: bigint): void {
    this.validateAgentVaultCall(signedTxXdr, agent, 'burn_float', 'burn_float', [
      nativeToScVal(Address.fromString(agent), { type: 'address' }),
      nativeToScVal(amount, { type: 'i128' }),
    ]);
  }

  /**
   * Checks that `signedTxXdr` holds exactly one invocation of `functionName`
   * on the agent vault contract, from `source`, with exactly `expectedArgs`.
   */
  private validateAgentVaultCall(
    signedTxXdr: string,
    source: string,
    functionName: string,
    label: string,
    expectedArgs: xdr.ScVal[],
  ): void {
    let parsed;
    try {
      parsed = TransactionBuilder.fromXDR(signedTxXdr, this.getNetworkPassphrase());
    } catch {
      throw AppError.badRequest(
        'signedTxXdr is not a valid transaction envelope',
        undefined,
        'signedTxXdr',
      );
    }

    const transaction = parsed instanceof FeeBumpTransaction ? parsed.innerTransaction : parsed;
    const mismatch = (detail: string) =>
      AppError.badRequest(
        `signedTxXdr does not match ${label}: ${detail}`,
        undefined,
        'signedTxXdr',
      );

    if (transaction.source !== source) {
      throw mismatch('source account');
    }
    if (
      transaction.operations.length !== 1 ||
      transaction.operations[0]?.type !== 'invokeHostFunction'
    ) {
      throw mismatch('expected exactly one contract invocation');
    }

    const operation = transaction.operations[0] as Operation.InvokeHostFunction;
    if (operation.source && operation.source !== source) {
      throw mismatch('operation source account');
    }
    if (operation.func.switch().name !== 'hostFunctionTypeInvokeContract') {
      throw mismatch('expected a contract invocation');
    }

    const invocation = operation.func.invokeContract();
    const contractId = Address.fromScAddress(invocation.contractAddress()).toString();
    if (contractId !== this.getAgentVaultContractId()) {
      throw mismatch('contract address');
    }

    const actualFunction = invocation.functionName();
    const decodedFunctionName = Buffer.isBuffer(actualFunction)
      ? actualFunction.toString('utf8')
      : actualFunction;
    if (decodedFunctionName !== functionName) {
      throw mismatch('contract function');
    }

    const actualArgs = invocation.args();
    const argsMatch =
      actualArgs.length === expectedArgs.length &&
      actualArgs.every(
        (arg, index) => arg.toXDR('base64') === expectedArgs[index]?.toXDR('base64'),
      );
    if (!argsMatch) {
      throw mismatch('contract arguments');
    }
  }

  /**
   * Validates all required Soroban configuration on startup.
   * Checks that each contract ID is present and is a valid Stellar contract
   * address, then confirms RPC connectivity with a lightweight health call.
   * Throws AppError.internal() with a clear message on any failure so the
   * caller (index.ts) can log and exit before the server accepts traffic.
   */
  async validateConfig(): Promise<void> {
    const contractChecks: Array<[string, string]> = [
      ['LOAN_MANAGER_CONTRACT_ID', env.LOAN_MANAGER_CONTRACT_ID ?? ''],
      ['LENDING_POOL_CONTRACT_ID', env.LENDING_POOL_CONTRACT_ID ?? ''],
      ['REMITTANCE_NFT_CONTRACT_ID', env.REMITTANCE_NFT_CONTRACT_ID ?? ''],
      ['MULTISIG_GOVERNANCE_CONTRACT_ID', env.MULTISIG_GOVERNANCE_CONTRACT_ID ?? ''],
      ['POOL_TOKEN_ADDRESS', env.POOL_TOKEN_ADDRESS ?? ''],
    ];

    for (const [name, value] of contractChecks) {
      if (!value) {
        throw AppError.internal(`${name} is not configured`);
      }
      if (!StrKey.isValidContract(value)) {
        throw AppError.internal(`${name} is not a valid Stellar contract address: "${value}"`);
      }
    }

    let rpcUrl: string;
    try {
      rpcUrl = getStellarRpcUrl();
    } catch (err) {
      throw AppError.internal(
        err instanceof Error ? err.message : 'Invalid Stellar RPC configuration',
      );
    }

    try {
      await this.getRpcServer().getHealth();
    } catch (err) {
      throw AppError.internal(
        `Stellar RPC is unreachable at ${rpcUrl}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    logger.withContext().info('Soroban configuration validated', {
      loanManagerContractId: env.LOAN_MANAGER_CONTRACT_ID,
      lendingPoolContractId: env.LENDING_POOL_CONTRACT_ID,
      rpcUrl,
    });
  }

  /**
   * Submits a signed transaction XDR to the Stellar network and polls
   * for the result.
   */
  async submitSignedTx(
    signedTxXdr: string,
    onSubmitted?: (txHash: string) => Promise<void>,
  ): Promise<{
    txHash: string;
    status: string;
    resultXdr?: string;
  }> {
    const server = this.getRpcServer();

    const tx = TransactionBuilder.fromXDR(signedTxXdr, this.getNetworkPassphrase());

    const sendResult = await server.sendTransaction(tx);
    const txHash = sendResult.hash;

    if (!txHash) {
      throw AppError.internal('Transaction submission returned no hash');
    }

    await onSubmitted?.(txHash);

    logger.withContext().info('Transaction submitted', {
      txHash,
      status: sendResult.status,
    });

    if (sendResult.status === 'ERROR' || sendResult.status === 'TRY_AGAIN_LATER') {
      logger.withContext().warn('Transaction rejected at submission', {
        txHash,
        status: sendResult.status,
        errorResult: sendResult.errorResult?.toXDR('base64'),
      });
      throw transactionNotSuccessful(txHash, sendResult.status);
    }

    // Poll for final result
    const polled = await server.pollTransaction(txHash, {
      attempts: 30,
      sleepStrategy: () => 1000,
    });

    if (polled.status !== 'SUCCESS') {
      throw transactionNotSuccessful(txHash, polled.status);
    }

    const resultXdr = polled.resultXdr ? polled.resultXdr.toXDR('base64') : undefined;

    return {
      txHash,
      status: polled.status,
      ...(resultXdr ? { resultXdr } : {}),
    };
  }

  /**
   * Reads the authoritative borrower score from the Remittance NFT contract.
   * Uses a lightweight simulation because `get_score` is a read-only call.
   */
  async getOnChainCreditScore(userPublicKey: string): Promise<number> {
    const server = this.getRpcServer();
    const contractId = this.getRemittanceNftContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair();

    const account = await server.getAccount(source.publicKey());
    const userScVal = nativeToScVal(Address.fromString(userPublicKey), {
      type: 'address',
    });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'get_score',
          args: [userScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const defaultScore = this.getDefaultCreditScore();
    let simulation: Awaited<ReturnType<typeof server.simulateTransaction>> | null = null;

    for (let attempt = 1; attempt <= SorobanService.SCORE_SIMULATION_RETRY_ATTEMPTS; attempt += 1) {
      simulation = await server.simulateTransaction(tx);
      if (!('error' in simulation)) {
        break;
      }

      const message = String(simulation.error ?? '');
      const isRetryable = this.isTransientRpcError(message);
      const hasMoreAttempts = attempt < SorobanService.SCORE_SIMULATION_RETRY_ATTEMPTS;
      if (!isRetryable || !hasMoreAttempts) {
        break;
      }

      logger.withContext().warn('Retrying get_score simulation after transient RPC failure', {
        borrower: userPublicKey,
        attempt,
        error: message,
      });
    }

    if (!simulation) {
      logger.withContext().warn('Falling back to default credit score: empty simulation', {
        borrower: userPublicKey,
        defaultScore,
      });
      return defaultScore;
    }

    if ('error' in simulation) {
      const message = String(simulation.error ?? '');
      if (this.isMissingScoreError(message) || this.isTransientRpcError(message)) {
        logger.withContext().warn('Falling back to default credit score', {
          borrower: userPublicKey,
          defaultScore,
          reason: message,
        });
        return defaultScore;
      }

      throw AppError.internal(`Failed to simulate get_score for ${userPublicKey}: ${message}`);
    }

    const retval = simulation.result?.retval;
    if (!retval) {
      logger.withContext().warn('Falling back to default credit score: no score returned', {
        borrower: userPublicKey,
        defaultScore,
      });
      return defaultScore;
    }

    const nativeScore = scValToNative(retval);
    const score = Number(nativeScore);
    if (!Number.isFinite(score)) {
      logger.withContext().warn('Falling back to default credit score: invalid score value', {
        borrower: userPublicKey,
        defaultScore,
        nativeScore,
      });
      return defaultScore;
    }

    return score;
  }

  /**
   * Reads score history entries from the RemittanceNFT contract.
   * The contract stores up to 50 entries (ledger, old_score, new_score, reason).
   *
   * The API returns entries sorted chronologically (ascending ledger).
   * Since the contract records ledgers (not wall-clock times), `timestamp`
   * is returned as the ledger sequence number.
   */
  async getOnChainScoreHistory(
    userPublicKey: string,
  ): Promise<Array<{ score: number; timestamp: number; reason: string }>> {
    const server = this.getRpcServer();
    const contractId = this.getRemittanceNftContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair();

    const account = await server.getAccount(source.publicKey());

    const userScVal = nativeToScVal(Address.fromString(userPublicKey), {
      type: 'address',
    });
    const offsetScVal = nativeToScVal(0, { type: 'u32' });
    const limitScVal = nativeToScVal(50, { type: 'u32' });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: 'get_score_history',
          args: [userScVal, offsetScVal, limitScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(
        `Failed to simulate get_score_history for ${userPublicKey}: ${String(simulation.error ?? '')}`,
      );
    }

    const retval = simulation.result?.retval;
    if (!retval) {
      return [];
    }

    const native = scValToNative(retval) as Array<{
      ledger: number;
      old_score: number;
      new_score: number;
      reason: string;
    }>;

    const entries = (Array.isArray(native) ? native : [])
      .map((entry) => ({
        score: Number(entry.new_score),
        timestamp: Number(entry.ledger),
        reason: String(entry.reason),
      }))
      .filter(
        (entry) =>
          Number.isFinite(entry.score) &&
          Number.isFinite(entry.timestamp) &&
          entry.reason.length > 0,
      )
      .sort((a, b) => a.timestamp - b.timestamp);

    return entries;
  }

  private stringifyBytes(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value instanceof Uint8Array) {
      return Array.from(value)
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    }
    if (Array.isArray(value) && value.every((item) => typeof item === 'number')) {
      return value.map((byte) => byte.toString(16).padStart(2, '0')).join('');
    }
    if (value && typeof value === 'object' && 'toString' in value) {
      return String(value);
    }
    return '';
  }

  private async simulateRemittanceNftRead(
    functionName: string,
    userPublicKey: string,
    extraArgs: ReturnType<typeof nativeToScVal>[] = [],
  ): Promise<unknown> {
    const server = this.getRpcServer();
    const contractId = this.getRemittanceNftContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair();

    const account = await server.getAccount(source.publicKey());
    const userScVal = nativeToScVal(Address.fromString(userPublicKey), {
      type: 'address',
    });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: contractId,
          function: functionName,
          args: [userScVal, ...extraArgs],
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(
        `Failed to simulate ${functionName} for ${userPublicKey}: ${String(simulation.error ?? '')}`,
      );
    }

    return simulation.result?.retval ? scValToNative(simulation.result.retval) : null;
  }

  async getRemittanceNftMetadata(userPublicKey: string): Promise<{
    score: number;
    historyHash: string;
    metadataUri: string;
    defaultCount: number;
    transferCooldownRemaining: number;
    lastUpdateLedger: number;
  } | null> {
    const nativeMetadata = (await this.simulateRemittanceNftRead(
      'get_metadata',
      userPublicKey,
    )) as Record<string, unknown> | null;

    if (!nativeMetadata) {
      return null;
    }

    const [defaultCountNative, cooldownNative, history] = await Promise.all([
      this.simulateRemittanceNftRead('get_default_count', userPublicKey),
      this.simulateRemittanceNftRead('get_transfer_cooldown_remaining', userPublicKey),
      this.getOnChainScoreHistory(userPublicKey).catch(() => []),
    ]);

    const latestHistoryEntry = history[history.length - 1];

    return {
      score: Number(nativeMetadata.score ?? 0),
      historyHash: this.stringifyBytes(nativeMetadata.history_hash),
      metadataUri: String(nativeMetadata.metadata_uri ?? ''),
      defaultCount: Number(defaultCountNative ?? 0),
      transferCooldownRemaining: Number(cooldownNative ?? 0),
      lastUpdateLedger: Number(latestHistoryEntry?.timestamp ?? 0),
    };
  }

  /**
   * Ping the Stellar RPC server to verify connectivity.
   * Calls getLatestLedger() with a 5-second timeout.
   */
  async healthCheck(): Promise<{
    connected: boolean;
    latestLedger?: number;
    error?: string;
  }> {
    try {
      const server = this.getRpcServer();
      const timeoutPromise = new Promise<{ connected: boolean; error: string }>((_, reject) =>
        setTimeout(() => reject(new Error('RPC timeout')), 5000),
      );

      const ledgerPromise = server.getLatestLedger().then((res) => ({
        connected: true,
        latestLedger: res.sequence,
      }));

      return await Promise.race([ledgerPromise, timeoutPromise as Promise<never>]);
    } catch (error) {
      return {
        connected: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Reads the current LP share price from the LendingPool contract.
   * Returns the on-chain value scaled by SHARE_PRICE_SCALE (1_000_000 = 1.0).
   */
  async getSharePrice(tokenAddress?: string): Promise<number> {
    const server = this.getRpcServer();
    const token = tokenAddress ?? this.getPoolTokenAddress();
    const poolId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair();

    const account = await server.getAccount(source.publicKey());
    const tokenScVal = nativeToScVal(Address.fromString(token), {
      type: 'address',
    });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: poolId,
          function: 'get_share_price',
          args: [tokenScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(`Failed to simulate get_share_price: ${simulation.error}`);
    }

    const retval = simulation.result?.retval;
    if (!retval) {
      throw AppError.internal('No share price returned by lending pool');
    }

    const nativePrice = scValToNative(retval);
    const price = Number(nativePrice);
    if (!Number.isFinite(price)) {
      throw AppError.internal('Invalid on-chain share price returned');
    }

    return price;
  }

  /**
   * Reads a depositor's LendingPool share balance for a token.
   * Returns the raw contract value in stroops as bigint.
   */
  async getShares(providerAddress: string, tokenAddress?: string): Promise<bigint> {
    const server = this.getRpcServer();
    const token = tokenAddress ?? this.getPoolTokenAddress();
    const poolId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair();

    const account = await server.getAccount(source.publicKey());
    const providerScVal = nativeToScVal(Address.fromString(providerAddress), {
      type: 'address',
    });
    const tokenScVal = nativeToScVal(Address.fromString(token), {
      type: 'address',
    });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: poolId,
          function: 'get_shares',
          args: [providerScVal, tokenScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(`Failed to simulate get_shares: ${simulation.error}`);
    }

    const retval = simulation.result?.retval;
    if (!retval) {
      throw AppError.internal('No shares returned by lending pool');
    }

    const nativeShares = scValToNative(retval);
    try {
      const shares =
        typeof nativeShares === 'bigint'
          ? nativeShares
          : typeof nativeShares === 'number' && Number.isSafeInteger(nativeShares)
            ? BigInt(nativeShares)
            : typeof nativeShares === 'string'
              ? BigInt(nativeShares)
              : null;
      if (shares === null || shares < 0n) {
        throw new Error('invalid shares');
      }
      return shares;
    } catch {
      throw AppError.internal('Invalid on-chain shares returned');
    }
  }

  /**
   * Reads the current available liquidity from the pool token.
   * This calls the token's balance function for the lending pool contract.
   */
  async getPoolBalance(): Promise<number> {
    const server = this.getRpcServer();
    const tokenAddress = this.getPoolTokenAddress();
    const poolId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair(); // Re-use read-only keypair

    const account = await server.getAccount(source.publicKey());
    const poolScVal = nativeToScVal(Address.fromString(poolId), {
      type: 'address',
    });

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: tokenAddress,
          function: 'balance',
          args: [poolScVal],
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(`Failed to simulate pool balance: ${simulation.error}`);
    }

    const retval = simulation.result?.retval;
    if (!retval) {
      throw AppError.internal('No balance returned by pool token');
    }

    const nativeBalance = scValToNative(retval);
    const balance = Number(nativeBalance);
    if (!Number.isFinite(balance)) {
      throw AppError.internal('Invalid on-chain balance returned');
    }

    return balance;
  }

  async getWithdrawalCooldownLedgers(): Promise<number> {
    const server = this.getRpcServer();
    const poolId = this.getLendingPoolContractId();
    const passphrase = this.getNetworkPassphrase();
    const source = this.getScoreReadSourceKeypair();

    const account = await server.getAccount(source.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: poolId,
          function: 'get_withdrawal_cooldown',
          args: [],
        }),
      )
      .setTimeout(30)
      .build();

    const simulation = await server.simulateTransaction(tx);
    if ('error' in simulation) {
      throw AppError.internal(`Failed to simulate get_withdrawal_cooldown: ${simulation.error}`);
    }

    const retval = simulation.result?.retval;
    if (!retval) {
      throw AppError.internal('No withdrawal cooldown returned by lending pool');
    }

    const nativeCooldown = scValToNative(retval);
    const cooldown = Number(nativeCooldown);
    if (!Number.isFinite(cooldown)) {
      throw AppError.internal('Invalid withdrawal cooldown returned');
    }

    return cooldown;
  }

  /**
   * Returns score adjustment constants for indexing.
   * Values are sourced from environment variables so they stay in sync
   * with the deployed RemittanceNFT contract constants without requiring
   * a hardcoded value in application logic.
   */
  getScoreConfig(): {
    repaymentDelta: number;
    defaultPenalty: number;
    latePenalty: number;
  } {
    const repaymentDelta = env.SCORE_DELTA_REPAY;
    const defaultPenalty = env.SCORE_DELTA_DEFAULT;
    const latePenalty = env.SCORE_DELTA_LATE;
    return { repaymentDelta, defaultPenalty, latePenalty };
  }

  /**
   * Validates that all score delta environment variables are valid integers.
   * Repayment delta must be positive, penalties must be positive (will be subtracted).
   * Throws AppError.internal() if any are invalid.
   */
  validateScoreConfig(): void {
    const configs = [
      {
        name: 'SCORE_DELTA_REPAY',
        value: String(env.SCORE_DELTA_REPAY),
        mustBePositive: true,
      },
      {
        name: 'SCORE_DELTA_DEFAULT',
        value: String(env.SCORE_DELTA_DEFAULT),
        mustBePositive: true,
      },
      {
        name: 'SCORE_DELTA_LATE',
        value: String(env.SCORE_DELTA_LATE),
        mustBePositive: true,
      },
    ];

    for (const { name, value, mustBePositive } of configs) {
      const num = Number.parseInt(value, 10);
      if (!Number.isInteger(num)) {
        throw AppError.internal(`${name} must be a valid integer: "${value}"`);
      }
      if (mustBePositive && num <= 0) {
        throw AppError.internal(`${name} must be a positive integer: ${num}`);
      }
    }

    logger.withContext().info('Score delta configuration validated', {
      repaymentDelta: String(env.SCORE_DELTA_REPAY),
      defaultPenalty: String(env.SCORE_DELTA_DEFAULT),
      latePenalty: String(env.SCORE_DELTA_LATE),
    });
  }
}

export const sorobanService = new SorobanService();
