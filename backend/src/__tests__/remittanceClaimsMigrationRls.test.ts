import { randomUUID } from 'node:crypto';
import { runner as migrate } from 'node-pg-migrate';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { PoolClient } from 'pg';
import { closePool, getClient } from '../db/connection.js';
import { describeIfDb } from './helpers/dbProbe.js';

const rlsTestRole = 'dukapay_cash_pickup_rls_test';

describeIfDb('remittance_claims RLS policies against PostgreSQL', () => {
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

  it('scopes recipient and agent reads, allows auditor reads, and blocks non-admin writes', async () => {
    const recipient = 'rls-recipient-a';
    const otherRecipient = 'rls-recipient-b';
    const agent = 'rls-agent-a';
    const otherAgent = 'rls-agent-b';
    const rows = [
      { id: randomUUID(), remittanceId: randomUUID(), recipient, agent },
      {
        id: randomUUID(),
        remittanceId: randomUUID(),
        recipient: otherRecipient,
        agent: otherAgent,
      },
      {
        id: randomUUID(),
        remittanceId: randomUUID(),
        recipient: 'rls-recipient-c',
        agent,
      },
    ];
    const insertRemittanceId = randomUUID();

    await client.query('BEGIN');
    try {
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${rlsTestRole}') THEN
            CREATE ROLE ${rlsTestRole} NOLOGIN NOSUPERUSER NOBYPASSRLS;
          END IF;
        END
        $$
      `);
      await client.query(`
        ALTER ROLE ${rlsTestRole} NOLOGIN NOSUPERUSER NOBYPASSRLS;
        GRANT USAGE ON SCHEMA public TO ${rlsTestRole};
        GRANT SELECT, INSERT, UPDATE ON remittance_claims TO ${rlsTestRole};
        GRANT ${rlsTestRole} TO CURRENT_USER;
      `);
      await client.query('ALTER TABLE remittance_claims FORCE ROW LEVEL SECURITY');
      await client.query(
        `SELECT set_config('app.claims.role', 'admin', true),
                set_config('app.claims.wallet', '', true)`,
      );

      for (const row of rows) {
        await client.query(
          `INSERT INTO remittances
             (id, sender_id, recipient_address, amount, from_currency, to_currency, xdr)
           VALUES ($1, 'rls-test-sender', $2, 1, 'XLM', 'XLM', 'rls-test-xdr')`,
          [row.remittanceId, row.recipient],
        );
        await client.query(
          `INSERT INTO remittance_claims
             (id, remittance_id, recipient_address, agent_address, amount_stroops, status)
           VALUES ($1, $2, $3, $4, 10000000, 'credited')`,
          [row.id, row.remittanceId, row.recipient, row.agent],
        );
      }
      await client.query(
        `INSERT INTO remittances
           (id, sender_id, recipient_address, amount, from_currency, to_currency, xdr)
         VALUES ($1, 'rls-test-sender', $2, 1, 'XLM', 'XLM', 'rls-test-xdr')`,
        [insertRemittanceId, recipient],
      );

      await client.query(`SET LOCAL ROLE ${rlsTestRole}`);

      await client.query(
        `SELECT set_config('app.claims.wallet', $1, true),
                set_config('app.claims.role', 'borrower', true)`,
        [recipient],
      );
      const recipientClaims = await client.query(
        'SELECT id FROM remittance_claims ORDER BY id',
      );
      expect(recipientClaims.rows.map((row) => row.id)).toEqual([rows[0]?.id]);

      await client.query(
        `SELECT set_config('app.claims.wallet', $1, true),
                set_config('app.claims.role', 'agent', true)`,
        [agent],
      );
      const agentClaims = await client.query(
        'SELECT id FROM remittance_claims ORDER BY id',
      );
      expect(agentClaims.rows.map((row) => row.id)).toEqual(
        rows.filter((row) => row.agent === agent).map((row) => row.id).sort(),
      );

      await client.query(
        `SELECT set_config('app.claims.wallet', '', true),
                set_config('app.claims.role', 'auditor', true)`,
      );
      const auditorClaims = await client.query('SELECT id FROM remittance_claims');
      expect(auditorClaims.rowCount).toBe(rows.length);

      await client.query(
        `SELECT set_config('app.claims.wallet', $1, true),
                set_config('app.claims.role', 'borrower', true)`,
        [recipient],
      );
      const update = await client.query(
        'UPDATE remittance_claims SET redeem_code = $2 WHERE id = $1',
        [rows[0]?.id, 'RLS-UPDATE-BLOCKED'],
      );
      expect(update.rowCount).toBe(0);

      await client.query('SAVEPOINT non_admin_insert');
      await expect(
        client.query(
          `INSERT INTO remittance_claims
             (remittance_id, recipient_address, agent_address, amount_stroops, status)
           VALUES ($1, $2, $3, 10000000, 'credited')`,
          [insertRemittanceId, recipient, agent],
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK TO SAVEPOINT non_admin_insert');
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
