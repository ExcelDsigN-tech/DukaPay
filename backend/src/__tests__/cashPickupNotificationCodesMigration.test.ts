import { createRequire } from 'node:module';
import path from 'node:path';
import { runner as migrate } from 'node-pg-migrate';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import type { PoolClient } from 'pg';
import { closePool, getClient } from '../db/connection.js';
import { describeIfDb } from './helpers/dbProbe.js';

type MigrationModule = {
  up: (pgm: { sql: (statement: string) => void }) => void;
  down: (pgm: { sql: (statement: string) => void }) => void;
};

const requireFromBackend = createRequire(path.join(process.cwd(), 'package.json'));
const migration = requireFromBackend(
  './migrations/1824000000000_strip-redeem-codes-from-cash-pickup-notifications.cjs',
) as MigrationModule;

const collectSql = (step: MigrationModule['up']): string[] => {
  const statements: string[] = [];
  step({ sql: (statement) => statements.push(statement) });
  return statements;
};

describeIfDb('strip redeem codes from cash pickup notifications migration', () => {
  let client: PoolClient;

  beforeAll(async () => {
    client = await getClient();
    await migrate({
      dbClient: client,
      migrationsTable: 'pgmigrations',
      dir: 'migrations/*.cjs',
      useGlob: true,
      direction: 'up',
      count: Infinity,
    });
  });

  afterAll(async () => {
    client?.release();
    await closePool();
  });

  it('removes the code from old cash pickup messages and leaves other notifications alone', async () => {
    const insert = async (type: string, title: string, message: string): Promise<number> => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO notifications (user_id, type, title, message)
         VALUES ('migration-1824-user', $1, $2, $3)
         RETURNING id`,
        [type, title, message],
      );
      return rows[0]!.id;
    };
    const messageOf = async (id: number): Promise<string> => {
      const { rows } = await client.query<{ message: string }>(
        'SELECT message FROM notifications WHERE id = $1',
        [id],
      );
      return rows[0]!.message;
    };

    await client.query('BEGIN');
    try {
      const oldPickup = await insert(
        'cash_pickup_ready',
        'Cash Pickup Ready',
        'Your cash pickup of 25.50 USDC is ready. Use one-time code AB12CD34 at the assigned agent.',
      );
      const unrelated = await insert(
        'repayment_confirmed',
        'Repayment Confirmed',
        'Use one-time code AB12CD34 at the assigned agent.',
      );

      for (const statement of collectSql(migration.up)) {
        await client.query(statement);
      }

      expect(await messageOf(oldPickup)).toBe(
        'Your cash pickup of 25.50 USDC is ready at the assigned agent.',
      );
      expect(await messageOf(unrelated)).toBe('Use one-time code AB12CD34 at the assigned agent.');

      // down is a no-op and does not bring the code back
      for (const statement of collectSql(migration.down)) {
        await client.query(statement);
      }
      expect(await messageOf(oldPickup)).toBe(
        'Your cash pickup of 25.50 USDC is ready at the assigned agent.',
      );
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
