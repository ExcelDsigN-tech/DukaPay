/**
 * DB-backed round-trip tests for exact score reversal on reorg rollback (#943).
 *
 * Runs against the real Postgres schema (contract_events + scores +
 * updateUserScoresBulk) in the `db` Jest project when a database is available.
 */
import { jest, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { Address, Keypair, nativeToScVal } from '@stellar/stellar-sdk';
import { query, closePool } from '../db/connection.js';
import { EventIndexer } from '../services/eventIndexer.js';
import { webhookService } from '../services/webhookService.js';
import { eventStreamService } from '../services/eventStreamService.js';
import { notificationService } from '../services/notificationService.js';
import { pubsubService } from '../services/pubsubService.js';
import { describeIfDb } from './helpers/dbProbe.js';

const CONTRACT_ID = 'CIT_943_SCORE_ROLLBACK';
const EVENT_PREFIX = 'it-943-';

function scAddress(address: string) {
  return nativeToScVal(Address.fromString(address), { type: 'address' });
}

function rawEvent(id: string, ledger: number, type: 'LoanRepaid' | 'LoanDefaulted', who: string) {
  const base = {
    id,
    pagingToken: `${ledger}`,
    ledger,
    ledgerClosedAt: '2026-03-29T00:00:00.000Z',
    txHash: `tx-${id}`,
    contractId: CONTRACT_ID,
  };
  const loanId = nativeToScVal(943, { type: 'u32' });
  return type === 'LoanRepaid'
    ? {
        ...base,
        topic: [nativeToScVal('LoanRepaid', { type: 'symbol' }), scAddress(who), loanId],
        value: nativeToScVal(250n, { type: 'i128' }),
      }
    : {
        ...base,
        topic: [nativeToScVal('LoanDefaulted', { type: 'symbol' }), loanId],
        value: scAddress(who),
      };
}

function newIndexer(rawEvents: unknown[]) {
  const indexer = new EventIndexer({ rpcUrl: 'https://rpc.test', contractId: CONTRACT_ID });
  (indexer as unknown as { rpc: { getEvents: unknown } }).rpc = {
    getEvents: async () => ({ events: rawEvents }),
  };
  return indexer;
}

function rollback(indexer: InstanceType<typeof EventIndexer>, ledger: number) {
  return (
    indexer as unknown as { rollbackFromLedger(ledger: number): Promise<void> }
  ).rollbackFromLedger(ledger);
}

describeIfDb('EventIndexer reorg score rollback against real schema (#943)', () => {
  let borrower: string;
  const createdBorrowers: string[] = [];

  async function cleanup() {
    await query('DELETE FROM contract_events WHERE contract_id = $1 OR event_id LIKE $2', [
      CONTRACT_ID,
      `${EVENT_PREFIX}%`,
    ]);
    await query('DELETE FROM ledger_checkpoints WHERE contract = $1', [CONTRACT_ID]);
    await query('DELETE FROM indexer_state WHERE contract = $1', [CONTRACT_ID]);
    if (createdBorrowers.length > 0) {
      await query('DELETE FROM scores WHERE borrower = ANY($1::text[])', [createdBorrowers]);
    }
  }

  beforeAll(async () => {
    await cleanup();
    jest.spyOn(webhookService, 'dispatch').mockResolvedValue(undefined);
    jest.spyOn(eventStreamService, 'broadcast').mockImplementation(() => {});
    jest.spyOn(notificationService, 'createNotification').mockResolvedValue(undefined as never);
    jest.spyOn(pubsubService, 'publish').mockResolvedValue(undefined);
  });

  beforeEach(() => {
    borrower = Keypair.random().publicKey();
    createdBorrowers.push(borrower);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    try {
      await cleanup();
    } finally {
      await closePool();
    }
  });

  async function seedScore(score: number) {
    await query(
      `INSERT INTO scores (borrower, score)
       VALUES ($1, $2)
       ON CONFLICT (borrower) DO UPDATE SET score = EXCLUDED.score`,
      [borrower, score],
    );
  }

  async function readScore(): Promise<number> {
    const res = await query('SELECT score FROM scores WHERE borrower = $1', [borrower]);
    return Number(res.rows[0]?.score);
  }

  it('reverses a repayment clamped at 850 back to 840', async () => {
    await seedScore(840);
    const indexer = newIndexer([rawEvent(`${EVENT_PREFIX}840`, 100, 'LoanRepaid', borrower)]);

    await indexer.processEvents(100, 100);
    expect(await readScore()).toBe(850);

    const recorded = await query(
      'SELECT score_delta_applied FROM contract_events WHERE event_id = $1',
      [`${EVENT_PREFIX}840`],
    );
    expect(recorded.rows[0]?.score_delta_applied).toBe(10);

    await rollback(indexer, 100);
    expect(await readScore()).toBe(840);
  });

  it('reverses a default clamped at 300 back to 310', async () => {
    await seedScore(310);
    const indexer = newIndexer([rawEvent(`${EVENT_PREFIX}310`, 101, 'LoanDefaulted', borrower)]);

    await indexer.processEvents(101, 101);
    expect(await readScore()).toBe(300);

    const recorded = await query(
      'SELECT score_delta_applied FROM contract_events WHERE event_id = $1',
      [`${EVENT_PREFIX}310`],
    );
    expect(recorded.rows[0]?.score_delta_applied).toBe(-10);

    await rollback(indexer, 101);
    expect(await readScore()).toBe(310);
  });

  it('reverses a multi-event clamped batch back to the original score', async () => {
    await seedScore(830);
    const indexer = newIndexer([
      rawEvent(`${EVENT_PREFIX}batch-1`, 102, 'LoanRepaid', borrower),
      rawEvent(`${EVENT_PREFIX}batch-2`, 103, 'LoanRepaid', borrower),
    ]);

    await indexer.processEvents(102, 103);
    expect(await readScore()).toBe(850);

    const recorded = await query(
      'SELECT event_id, score_delta_applied FROM contract_events WHERE event_id LIKE $1 ORDER BY ledger ASC',
      [`${EVENT_PREFIX}batch-%`],
    );
    expect(
      recorded.rows.map((r: { score_delta_applied: number }) => r.score_delta_applied),
    ).toEqual([0, 20]);

    await rollback(indexer, 102);
    expect(await readScore()).toBe(830);
  });
});
