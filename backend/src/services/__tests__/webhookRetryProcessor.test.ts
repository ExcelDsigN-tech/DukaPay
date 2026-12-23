import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';

type MockQueryResult = { rows: unknown[]; rowCount?: number };

const mockQuery: jest.MockedFunction<
  (text: string, params?: unknown[]) => Promise<MockQueryResult>
> = jest.fn();

jest.unstable_mockModule('../../db/connection.js', () => ({
  default: { query: mockQuery },
  query: mockQuery,
  getClient: jest.fn(),
  closePool: jest.fn(),
}));

jest.unstable_mockModule('../../middleware/metrics.js', () => ({
  refreshWebhookRetryQueueDepth: jest.fn(),
}));

jest.unstable_mockModule('../jobMetricsService.js', () => ({
  jobMetricsService: {
    recordSuccess: jest.fn(),
    recordFailure: jest.fn(),
  },
}));

// The dispatch-time SSRF guard (#641) resolves every callback host. Stub DNS
// so tests don't hit the network: real lookups made send order and timing
// nondeterministic. Plain functions so mock resets can't clear them.
jest.unstable_mockModule('node:dns/promises', () => {
  const resolve4 = async () => ['93.184.216.34'];
  const resolve6 = async () => [] as string[];
  return { default: { resolve4, resolve6 }, resolve4, resolve6 };
});

const { WebhookService, getRetryDelayMs } = await import('../webhookService.js');

const MAX_RETRY_ATTEMPTS = 4;

function deliveryRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    subscription_id: 1,
    callback_url: 'https://hook.example.com/callback',
    secret: null,
    event_id: 'evt-001',
    event_type: 'LoanApproved',
    payload: { eventId: 'evt-001', eventType: 'LoanApproved', loanId: 42 },
    attempt_count: 0,
    ...overrides,
  };
}

describe('WebhookRetryProcessor', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('processRetries', () => {
    it('handles no pending deliveries gracefully', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await WebhookService.processRetries();

      expect(mockQuery).toHaveBeenCalledTimes(1);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining('FROM webhook_deliveries'),
        expect.any(Array),
      );
    });

    it('retries a pending delivery successfully', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: true,
        status: 200,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const row = deliveryRow({ attempt_count: 1 });
      mockQuery
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://hook.example.com/callback',
        expect.objectContaining({ method: 'POST' }),
      );

      const updateCall = mockQuery.mock.calls[1] as [string, unknown[]];
      expect(updateCall[0]).toContain('UPDATE webhook_deliveries');
      expect(updateCall[1]?.[0]).toBe(2); // attempt_count = 1 + 1
      expect(updateCall[1]?.[1]).toBe(200); // last_status_code
      expect(updateCall[1]?.[2]).toBeInstanceOf(Date); // delivered_at
    });

    it('schedules backoff retry on failure', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: false,
        status: 503,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const row = deliveryRow({ attempt_count: 0 });
      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      mockQuery
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const updateCall = mockQuery.mock.calls[1] as [string, unknown[]];
      expect(updateCall[0]).toContain('UPDATE webhook_deliveries');
      expect(updateCall[1]?.[0]).toBe(1); // attempt_count
      expect(updateCall[1]?.[1]).toBe(503); // last_status_code
      expect(updateCall[1]?.[2]).toBe('Webhook returned status 503');
      expect(updateCall[1]?.[3]).toEqual(new Date(now + getRetryDelayMs(1))); // next_retry_at
    });

    it('sets next_retry_at with progressive backoff on multiple failures', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: false,
        status: 500,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      const row = deliveryRow({ attempt_count: 2 });
      mockQuery
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      const updateCall = mockQuery.mock.calls[1] as [string, unknown[]];
      expect(updateCall[1]?.[0]).toBe(3); // attempt_count = 2 + 1
      expect(updateCall[1]?.[3]).toEqual(new Date(now + getRetryDelayMs(3)));

      // Backoff should increase with each attempt
      expect(getRetryDelayMs(1)).toBe(5 * 60 * 1000);
      expect(getRetryDelayMs(2)).toBe(15 * 60 * 1000);
      expect(getRetryDelayMs(3)).toBe(45 * 60 * 1000);
    });
  });

  describe('circuit-breaker behavior (max attempts)', () => {
    it('permanently fails delivery after max retry attempts', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: false,
        status: 500,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      // attempt_count = MAX_RETRY_ATTEMPTS - 1 means next attempt will hit the limit
      const row = deliveryRow({ attempt_count: MAX_RETRY_ATTEMPTS - 1 });
      mockQuery
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const updateCall = mockQuery.mock.calls[1] as [string, unknown[]];
      expect(updateCall[1]?.[0]).toBe(MAX_RETRY_ATTEMPTS); // attempt_count = MAX
      expect(updateCall[1]?.[1]).toBe(500); // last_status_code
      // next_retry_at should be null (permanently failed)
      expect(updateCall[1]?.[3]).toBeNull();
    });

    it('does not pick up deliveries at max attempts (circuit open)', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: true,
        status: 200,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      // attempt_count >= MAX_RETRY_ATTEMPTS should be filtered out by the query
      mockQuery.mockResolvedValueOnce({
        rows: [deliveryRow({ attempt_count: MAX_RETRY_ATTEMPTS })],
      });

      await WebhookService.processRetries();

      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('subscriber isolation', () => {
    it('processes remaining deliveries when one delivery fails', async () => {
      let callCount = 0;
      const fetchMock = jest.fn(async () => {
        callCount++;
        if (callCount === 1) {
          return { ok: false, status: 500 };
        }
        return { ok: true, status: 200 };
      }) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const row1 = deliveryRow({
        id: 1,
        subscription_id: 1,
        callback_url: 'https://degraded.example.com/callback',
        attempt_count: 1,
      });
      const row2 = deliveryRow({
        id: 2,
        subscription_id: 2,
        callback_url: 'https://healthy.example.com/callback',
        attempt_count: 1,
      });

      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      mockQuery
        .mockResolvedValueOnce({ rows: [row1, row2] })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0]?.[0]).toBe('https://degraded.example.com/callback');
      expect(fetchMock.mock.calls[1]?.[0]).toBe('https://healthy.example.com/callback');

      // Both deliveries should have been processed (one failed, one succeeded)
      expect(mockQuery).toHaveBeenCalledTimes(3);
      // Result updates only; the claim query is an UPDATE too.
      const updateCalls = mockQuery.mock.calls.filter((call) =>
        (call[0] as string).includes('SET attempt_count'),
      );
      expect(updateCalls).toHaveLength(2);
    });

    it('continues processing other deliveries even after a network error on one', async () => {
      let callCount = 0;
      const fetchMock = jest.fn(async () => {
        callCount++;
        if (callCount === 1) {
          throw new Error('Network timeout');
        }
        return { ok: true, status: 200 };
      }) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const row1 = deliveryRow({
        id: 1,
        subscription_id: 1,
        callback_url: 'https://failing.example.com/callback',
        attempt_count: 0,
      });
      const row2 = deliveryRow({
        id: 2,
        subscription_id: 2,
        callback_url: 'https://good.example.com/callback',
        attempt_count: 0,
      });

      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      mockQuery
        .mockResolvedValueOnce({ rows: [row1, row2] })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Both deliveries should have been updated in DB
      // Result updates only; the claim query is an UPDATE too.
      const updateCalls = mockQuery.mock.calls.filter((call) =>
        (call[0] as string).includes('SET attempt_count'),
      );
      expect(updateCalls).toHaveLength(2);
    });
  });

  describe('batch recovery (#1026)', () => {
    it('counts an undecryptable secret as an attempt and still sends the rest', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: true,
        status: 200,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      mockQuery
        .mockResolvedValueOnce({
          rows: [
            deliveryRow({ id: 1, attempt_count: 1 }),
            deliveryRow({ id: 2, attempt_count: 1, secret: 'pii:v1:not-a-valid-token' }),
            deliveryRow({ id: 3, attempt_count: 1 }),
          ],
        })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(mockQuery).toHaveBeenCalledTimes(4);
      const failedUpdate = mockQuery.mock.calls[2] as [string, unknown[]];
      expect(failedUpdate[0]).toContain('SET attempt_count');
      expect(failedUpdate[1][0]).toBe(2); // attempt_count = 1 + 1
      expect(failedUpdate[1][2]).toEqual(new Date(now + getRetryDelayMs(2))); // next_retry_at
      expect(failedUpdate[1][4]).toBe(2); // delivery id
    });

    it('stops retrying an undecryptable secret at the attempt limit', async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            deliveryRow({
              attempt_count: MAX_RETRY_ATTEMPTS - 1,
              secret: 'pii:v1:not-a-valid-token',
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.processRetries();

      const failedUpdate = mockQuery.mock.calls[1] as [string, unknown[]];
      expect(failedUpdate[1][0]).toBe(MAX_RETRY_ATTEMPTS);
      expect(failedUpdate[1][2]).toBeNull(); // next_retry_at
    });

    it('leases each claim for a few minutes and keeps claiming after a full batch', async () => {
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
      })) as unknown as typeof fetch;

      mockQuery.mockResolvedValueOnce({
        rows: [1, 2, 3, 4, 5].map((id) => deliveryRow({ id, attempt_count: 1 })),
      });
      for (let i = 0; i < 5; i++) {
        mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      }
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await WebhookService.processRetries();

      const claims = mockQuery.mock.calls.filter((call) => call[0].includes('SKIP LOCKED'));
      expect(claims).toHaveLength(2);
      const [claimedAt, , batchSize, leaseUntil] = claims[0]![1] as [Date, number, number, Date];
      expect(batchSize).toBe(5);
      expect(leaseUntil.getTime() - claimedAt.getTime()).toBeLessThanOrEqual(5 * 60 * 1000);
    });
  });

  describe('lease timeout guard (#1058)', () => {
    it('stops sending when the lease cannot cover the next request and releases the rest', async () => {
      // Align with the claim's new Date() clock, not a spy an earlier test left.
      let nowMs = new Date().getTime();
      const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => nowMs);
      try {
        const fetchMock = jest.fn(async () => {
          // Simulate a slow send that uses up the whole lease.
          nowMs += 10 * 60 * 1000;
          return { ok: true, status: 200 };
        }) as unknown as jest.MockedFunction<typeof fetch>;
        global.fetch = fetchMock as unknown as typeof fetch;

        mockQuery
          .mockResolvedValueOnce({
            rows: [1, 2, 3].map((id) => deliveryRow({ id, attempt_count: 1 })),
          })
          .mockResolvedValueOnce({ rows: [], rowCount: 1 })
          .mockResolvedValueOnce({ rows: [], rowCount: 1 });

        await WebhookService.processRetries();

        const claimCall = mockQuery.mock.calls.find((call) =>
          (call[0] as string).includes('SKIP LOCKED'),
        ) as [string, unknown[]];
        const leaseUntil = claimCall[1][3] as Date;

        // Only the first delivery was sent; the other two were handed back.
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const releaseCall = mockQuery.mock.calls.find((call) =>
          (call[0] as string).includes('ANY($2::int[])'),
        ) as [string, unknown[]] | undefined;
        expect(releaseCall).toBeDefined();
        expect(releaseCall![0]).toContain('next_retry_at = $3');
        expect(releaseCall![1]).toEqual([expect.any(Date), [2, 3], leaseUntil]);
      } finally {
        nowSpy.mockRestore();
      }
    });

    it('defers every claimed delivery when no time is left in the lease', async () => {
      const pastLease = new Date().getTime() + 4 * 60 * 1000;
      const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => pastLease);
      try {
        const fetchMock = jest.fn(async () => ({
          ok: true,
          status: 200,
        })) as unknown as jest.MockedFunction<typeof fetch>;
        global.fetch = fetchMock as unknown as typeof fetch;

        mockQuery
          .mockResolvedValueOnce({
            rows: [1, 2].map((id) => deliveryRow({ id, attempt_count: 1 })),
          })
          .mockResolvedValueOnce({ rows: [], rowCount: 1 });

        await WebhookService.processRetries();

        const claimCall = mockQuery.mock.calls.find((call) =>
          (call[0] as string).includes('SKIP LOCKED'),
        ) as [string, unknown[]];
        const leaseUntil = claimCall[1][3] as Date;
        expect(fetchMock).not.toHaveBeenCalled();
        const releaseCall = mockQuery.mock.calls.find((call) =>
          (call[0] as string).includes('ANY($2::int[])'),
        ) as [string, unknown[]] | undefined;
        expect(releaseCall![1]).toEqual([expect.any(Date), [1, 2], leaseUntil]);
      } finally {
        nowSpy.mockRestore();
      }
    });

    it('does not let a concurrent worker claim an active lease', async () => {
      const fetchMock = jest.fn(async () => ({
        ok: true,
        status: 200,
      })) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      mockQuery
        .mockResolvedValueOnce({ rows: [deliveryRow({ id: 1, attempt_count: 1 })] }) // worker A claim
        .mockResolvedValueOnce({ rows: [] }) // worker B claim: row held by active lease
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }); // worker A result update

      await Promise.all([WebhookService.processRetries(), WebhookService.processRetries()]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const claims = mockQuery.mock.calls.filter((call) =>
        (call[0] as string).includes('SKIP LOCKED'),
      ) as [string, unknown[]][];
      expect(claims).toHaveLength(2);
      for (const [sql, params] of claims) {
        // Rows whose lease expired become due again; active leases are locked.
        expect(sql).toContain('next_retry_at <= $1');
        expect(sql).toContain('FOR UPDATE SKIP LOCKED');
        const [claimedAt, , , leaseUntil] = params as [Date, number, number, Date];
        expect(leaseUntil.getTime()).toBeGreaterThan(claimedAt.getTime());
      }
    });
  });

  describe('retryWebhookDelivery edge cases', () => {
    it('handles network timeout errors gracefully', async () => {
      const fetchMock = jest.fn(async () => {
        throw new Error('fetch failed');
      }) as unknown as jest.MockedFunction<typeof fetch>;
      global.fetch = fetchMock as unknown as typeof fetch;

      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await WebhookService.retryWebhookDelivery(
        1,
        1,
        'https://hook.example.com/callback',
        undefined,
        'evt-001',
        'LoanApproved',
        { eventId: 'evt-001' },
        0,
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const updateCall = mockQuery.mock.calls[0] as [string, unknown[]];
      expect(updateCall[0]).toContain('UPDATE webhook_deliveries');
      expect(updateCall[1]?.[0]).toBe(1); // attempt_count
      expect(updateCall[1]?.[1]).toBe('fetch failed'); // last_error
      expect(updateCall[1]?.[2]).toEqual(new Date(now + getRetryDelayMs(1))); // next_retry_at
    });
  });
});
