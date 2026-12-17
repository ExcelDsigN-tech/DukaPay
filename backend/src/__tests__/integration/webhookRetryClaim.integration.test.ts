import { describe, it, expect, afterAll, beforeEach, jest } from '@jest/globals';
import { closePool, query } from '../../db/connection.js';
import { WebhookService } from '../../services/webhookService.js';

// SKIP LOCKED only means something against a real Postgres, so this suite is
// gated like the other DB-backed integration suites.
const describeIfDb = process.env.INTEGRATION_TESTS === 'true' ? describe : describe.skip;

describeIfDb('Integration: webhook retry claim against real schema', () => {
  const CALLBACK_URL = 'https://webhook-claim-test.invalid/hook';
  const EVENT_PREFIX = 'webhook-claim-test-';
  const DUE_ROWS = 20;

  const cleanup = async () => {
    await query(`DELETE FROM webhook_subscriptions WHERE callback_url = $1`, [CALLBACK_URL]);
  };

  afterAll(async () => {
    await cleanup();
    jest.restoreAllMocks();
    await closePool();
  });

  beforeEach(async () => {
    jest.restoreAllMocks();
    await cleanup();

    const sub = await query(
      `INSERT INTO webhook_subscriptions (callback_url, event_types, secret, is_active)
       VALUES ($1, '["loan.created"]'::jsonb, NULL, true)
       RETURNING id`,
      [CALLBACK_URL],
    );
    const subscriptionId = (sub.rows[0] as { id: number }).id;

    for (let i = 0; i < DUE_ROWS; i++) {
      await query(
        `INSERT INTO webhook_deliveries
           (subscription_id, event_id, event_type, payload, attempt_count, next_retry_at)
         VALUES ($1, $2, 'loan.created', '{}'::jsonb, 1, NOW() - INTERVAL '1 minute')`,
        [subscriptionId, `${EVENT_PREFIX}${i}`],
      );
    }
  });

  it('delivers each due row once when two runs overlap', async () => {
    const sentIds: number[] = [];
    // Stand in for the HTTP send: record the row and hold the run open so the
    // two processRetries calls overlap for their whole batch.
    jest
      .spyOn(WebhookService, 'retryWebhookDelivery')
      .mockImplementation(async (deliveryId: number) => {
        sentIds.push(deliveryId);
        await new Promise((resolve) => setTimeout(resolve, 5));
      });

    await Promise.all([WebhookService.processRetries(), WebhookService.processRetries()]);

    const due = await query(
      `SELECT wd.id FROM webhook_deliveries wd
       JOIN webhook_subscriptions ws ON ws.id = wd.subscription_id
       WHERE ws.callback_url = $1`,
      [CALLBACK_URL],
    );
    const dueIds = due.rows.map((row) => (row as { id: number }).id).sort((a, b) => a - b);

    expect(sentIds).toHaveLength(DUE_ROWS);
    expect(new Set(sentIds).size).toBe(DUE_ROWS);
    expect([...sentIds].sort((a, b) => a - b)).toEqual(dueIds);
  });

  it('leaves claimed rows out of the next run until the lease runs out', async () => {
    const spy = jest
      .spyOn(WebhookService, 'retryWebhookDelivery')
      .mockImplementation(async () => {});

    await WebhookService.processRetries();
    expect(spy).toHaveBeenCalledTimes(DUE_ROWS);

    spy.mockClear();
    await WebhookService.processRetries();
    expect(spy).not.toHaveBeenCalled();

    const leased = await query(
      `SELECT COUNT(*)::int AS n FROM webhook_deliveries wd
       JOIN webhook_subscriptions ws ON ws.id = wd.subscription_id
       WHERE ws.callback_url = $1 AND wd.next_retry_at > NOW()
         AND wd.next_retry_at <= NOW() + INTERVAL '5 minutes'`,
      [CALLBACK_URL],
    );
    expect((leased.rows[0] as { n: number }).n).toBe(DUE_ROWS);
  });
});
