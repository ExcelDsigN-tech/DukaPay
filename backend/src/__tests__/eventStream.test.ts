import request from 'supertest';
import { jest } from '@jest/globals';
import { Keypair } from '@stellar/stellar-sdk';
import { ipKeyGenerator } from 'express-rate-limit';
import { generateJwtToken } from '../services/authService.js';

type MockQueryResult = { rows: unknown[]; rowCount?: number };

const VALID_API_KEY = 'test-internal-key';

process.env.JWT_SECRET = 'test-jwt-secret-min-32-chars-long!!';
process.env.INTERNAL_API_KEY = VALID_API_KEY;

const mockQuery: jest.MockedFunction<
  (text: string, params?: unknown[]) => Promise<MockQueryResult>
> = jest.fn();
jest.unstable_mockModule('../db/connection.js', () => ({
  default: { query: mockQuery },
  query: mockQuery,
  getClient: jest.fn(),
  closePool: jest.fn(),
  withTransaction: jest.fn(),
}));

await import('../db/connection.js');
const { default: app } = await import('../app.js');
const { eventStreamService } = await import('../services/eventStreamService.js');

const bearer = (publicKey: string) => ({
  Authorization: `Bearer ${generateJwtToken(publicKey)}`,
});

afterEach(() => {
  jest.clearAllMocks();
  eventStreamService.reset();
});

afterAll(() => {
  delete process.env.INTERNAL_API_KEY;
  delete process.env.JWT_SECRET;
});

// ---------------------------------------------------------------------------
// GET /api/events/stream
// ---------------------------------------------------------------------------
describe('GET /api/events/stream', () => {
  it('should reject unauthenticated SSE requests', async () => {
    const response = await request(app).get('/api/events/stream');
    expect(response.status).toBe(401);
  });

  it('should reject token passed in query string', async () => {
    const token = generateJwtToken('GQUERYTOKENUSER');
    const response = await request(app).get(`/api/events/stream?token=${token}`);

    expect(response.status).toBe(401);
  });

  it('should reject borrower stream access for a different wallet', async () => {
    const response = await request(app)
      .get(`/api/events/stream?borrower=${Keypair.random().publicKey()}`)
      .set(bearer(Keypair.random().publicKey()));

    expect(response.status).toBe(403);
  });

  it('returns 429 when this IP already holds the maximum public solvency streams', async () => {
    // supertest connects from the loopback address
    const ip = ipKeyGenerator('::ffff:127.0.0.1');
    const max = eventStreamService.getMaxPublicSolvencyConnectionsPerIp();
    for (let i = 0; i < max; i += 1) {
      eventStreamService.subscribePublicSolvency(
        { write: jest.fn() } as unknown as import('express').Response,
        ip,
      );
    }

    const response = await request(app).get('/api/events/stream?topic=public-solvency');

    expect(response.status).toBe(429);
    expect(eventStreamService.getPublicSolvencyConnectionCount(ip)).toBe(max);
  });
});

// ---------------------------------------------------------------------------
// GET /api/events/status
// ---------------------------------------------------------------------------
describe('GET /api/events/status', () => {
  it('should reject requests without API key', async () => {
    const response = await request(app).get('/api/events/status');
    expect(response.status).toBe(401);
  });

  it('should return connection counts with valid API key', async () => {
    const response = await request(app).get('/api/events/status').set('x-api-key', VALID_API_KEY);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toBeDefined();
    expect(typeof response.body.data.total).toBe('number');
    expect(typeof response.body.data.borrower).toBe('number');
    expect(typeof response.body.data.admin).toBe('number');
    expect(typeof response.body.data.publicSolvency).toBe('number');
  });
});

// ---------------------------------------------------------------------------
// EventStreamService unit tests
// ---------------------------------------------------------------------------
describe('EventStreamService', () => {
  it('should track connection counts', () => {
    const counts = eventStreamService.getConnectionCount();
    expect(counts.total).toBeGreaterThanOrEqual(0);
    expect(counts.borrower).toBeGreaterThanOrEqual(0);
    expect(counts.admin).toBeGreaterThanOrEqual(0);
    expect(counts.publicSolvency).toBeGreaterThanOrEqual(0);
  });

  it('should subscribe and unsubscribe borrower clients', () => {
    const mockRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribeAddress('testUser', 'testUser', mockRes);
    const counts = eventStreamService.getConnectionCount();
    expect(counts.borrower).toBeGreaterThanOrEqual(1);

    unsubscribe();
    const countsAfter = eventStreamService.getConnectionCount();
    expect(countsAfter.borrower).toBeLessThan(counts.borrower + 1);
  });

  it('should subscribe and unsubscribe admin clients', () => {
    const mockRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribeAll('adminUser', mockRes);
    const counts = eventStreamService.getConnectionCount();
    expect(counts.admin).toBeGreaterThanOrEqual(1);

    unsubscribe();
  });

  it('should broadcast events to borrower clients', () => {
    const mockRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribeAddress('BORROWER1', 'BORROWER1', mockRes);

    eventStreamService.broadcast({
      eventId: 'evt-1',
      eventType: 'LoanRepaid',
      address: 'BORROWER1',
      ledger: 1000,
      ledgerClosedAt: '2026-03-01T00:00:00Z',
      txHash: 'abc123',
    });

    expect(mockRes.write).toHaveBeenCalledTimes(1);
    const writtenData = (mockRes.write as jest.Mock).mock.calls[0]?.[0] as string | undefined;
    expect(writtenData).toBeDefined();
    expect(writtenData).toContain('id: evt-1');
    expect(writtenData).toContain('event: loan-event');
    expect(writtenData).toContain('LoanRepaid');

    unsubscribe();
  });

  it('should broadcast events to admin clients', () => {
    const mockRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribeAll('adminUser', mockRes);

    eventStreamService.broadcast({
      eventId: 'evt-2',
      eventType: 'LoanApproved',
      address: 'SOMEONE',
      ledger: 2000,
      ledgerClosedAt: '2026-03-02T00:00:00Z',
      txHash: 'def456',
    });

    expect(mockRes.write).toHaveBeenCalledTimes(1);

    const writtenData = (mockRes.write as jest.Mock).mock.calls[0]?.[0] as string | undefined;
    expect(writtenData).toBeDefined();
    expect(writtenData).toContain('id: evt-2');
    expect(writtenData).toContain('event: loan-event');

    unsubscribe();
  });

  it('should not broadcast to unrelated borrower clients', () => {
    const mockRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribeAddress('BORROWER_A', 'BORROWER_A', mockRes);

    eventStreamService.broadcast({
      eventId: 'evt-3',
      eventType: 'LoanRepaid',
      address: 'BORROWER_B',
      ledger: 3000,
      ledgerClosedAt: '2026-03-03T00:00:00Z',
      txHash: 'ghi789',
    });

    expect(mockRes.write).not.toHaveBeenCalled();

    unsubscribe();
  });

  it('should enforce a maximum of three connections per user', () => {
    const createMockResponse = () =>
      ({
        write: jest.fn(),
      }) as unknown as import('express').Response;

    expect(eventStreamService.canOpenConnection('BORROWER_LIMIT')).toBe(true);

    const unsubscribers = [
      eventStreamService.subscribeAddress('BORROWER_LIMIT', 'BORROWER_LIMIT', createMockResponse()),
      eventStreamService.subscribeAddress('BORROWER_LIMIT', 'BORROWER_LIMIT', createMockResponse()),
      eventStreamService.subscribeAddress('BORROWER_LIMIT', 'BORROWER_LIMIT', createMockResponse()),
    ];

    expect(eventStreamService.getUserConnectionCount('BORROWER_LIMIT')).toBe(3);
    expect(eventStreamService.canOpenConnection('BORROWER_LIMIT')).toBe(false);

    unsubscribers.forEach((unsubscribe) => unsubscribe());
  });

  it('should close active SSE connections with a shutdown event', () => {
    const borrowerRes = {
      write: jest.fn(),
      end: jest.fn(),
    } as unknown as import('express').Response;
    const adminRes = {
      write: jest.fn(),
      end: jest.fn(),
    } as unknown as import('express').Response;

    eventStreamService.subscribeAddress('BORROWER1', 'BORROWER1', borrowerRes);
    eventStreamService.subscribeAll('ADMIN1', adminRes);

    eventStreamService.closeAllConnections('Server shutting down');

    expect(borrowerRes.write).toHaveBeenCalledWith(expect.stringContaining('event: shutdown'));
    expect(adminRes.write).toHaveBeenCalledWith(expect.stringContaining('"type":"shutdown"'));
    expect(borrowerRes.end).toHaveBeenCalledTimes(1);
    expect(adminRes.end).toHaveBeenCalledTimes(1);
    expect(eventStreamService.getConnectionCount().total).toBe(0);
  });

  it('should emit replay-compatible SSE event payload from sendEvent', () => {
    const mockRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    eventStreamService.sendEvent(mockRes, {
      eventId: 'evt-99',
      eventType: 'LoanRequested',
      address: 'GBORROWER',
      ledger: 999,
      ledgerClosedAt: '2026-03-09T00:00:00Z',
      txHash: 'xyz999',
    });

    expect(mockRes.write).toHaveBeenCalledTimes(1);
    expect(mockRes.write).toHaveBeenCalledWith(expect.stringContaining('id: evt-99'));
    expect(mockRes.write).toHaveBeenCalledWith(expect.stringContaining('event: loan-event'));
    expect(mockRes.write).toHaveBeenCalledWith(expect.stringContaining('LoanRequested'));
  });

  it('should broadcast pause and unpause events to non-admin subscribers', () => {
    const nonAdminRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribeAddress(
      'BORROWER_USER',
      'BORROWER_USER',
      nonAdminRes,
    );

    eventStreamService.broadcast({
      eventId: 'evt-pause-1',
      eventType: 'PoolPaused',
      ledger: 5000,
      ledgerClosedAt: '2026-03-10T00:00:00Z',
      txHash: 'pause123',
    });

    expect(nonAdminRes.write).toHaveBeenCalledTimes(1);
    const pauseWrite = (nonAdminRes.write as jest.Mock).mock.calls[0]?.[0] as string | undefined;
    expect(pauseWrite).toBeDefined();
    expect(pauseWrite).toContain('PoolPaused');

    eventStreamService.broadcast({
      eventId: 'evt-unpause-1',
      eventType: 'PoolUnpaused',
      ledger: 5001,
      ledgerClosedAt: '2026-03-10T01:00:00Z',
      txHash: 'unpause123',
    });

    expect(nonAdminRes.write).toHaveBeenCalledTimes(2);
    const unpauseWrite = (nonAdminRes.write as jest.Mock).mock.calls[1]?.[0] as string | undefined;
    expect(unpauseWrite).toBeDefined();
    expect(unpauseWrite).toContain('PoolUnpaused');

    unsubscribe();
  });

  it('sends public solvency subscribers only a generic refresh for vault events', () => {
    const publicRes = {
      write: jest.fn(),
    } as unknown as import('express').Response;

    const unsubscribe = eventStreamService.subscribePublicSolvency(publicRes);
    eventStreamService.broadcast({
      eventId: 'evt-float-1',
      eventType: 'FloatMinted',
      address: 'GAGENT',
      amount: '5000000',
      ledger: 7000,
      ledgerClosedAt: '2026-03-10T00:00:00Z',
      txHash: 'secret-detail-not-forwarded',
    });
    eventStreamService.broadcast({
      eventId: 'evt-loan-1',
      eventType: 'LoanRepaid',
      address: 'GBORROWER',
      amount: '10000000',
      ledger: 7001,
      ledgerClosedAt: '2026-03-10T00:00:05Z',
      txHash: 'loan-event-not-forwarded',
    });

    expect(publicRes.write).toHaveBeenCalledTimes(1);
    expect(publicRes.write).toHaveBeenCalledWith('data: {"type":"solvency_updated"}\n\n');
    unsubscribe();
  });

  describe('public solvency connections per IP', () => {
    const publicRes = () => ({ write: jest.fn() }) as unknown as import('express').Response;

    it('limits one IP but still lets a second IP connect', () => {
      const max = eventStreamService.getMaxPublicSolvencyConnectionsPerIp();
      for (let i = 0; i < max; i += 1) {
        expect(eventStreamService.canOpenPublicSolvencyConnection('203.0.113.1')).toBe(true);
        eventStreamService.subscribePublicSolvency(publicRes(), '203.0.113.1');
      }

      expect(eventStreamService.canOpenPublicSolvencyConnection('203.0.113.1')).toBe(false);
      expect(eventStreamService.canOpenPublicSolvencyConnection('203.0.113.2')).toBe(true);
      eventStreamService.subscribePublicSolvency(publicRes(), '203.0.113.2');
      expect(eventStreamService.getConnectionCount().publicSolvency).toBe(max + 1);
    });

    it('frees the slot when a stream closes, even if close and error both fire', () => {
      const max = eventStreamService.getMaxPublicSolvencyConnectionsPerIp();
      const unsubscribes = Array.from({ length: max }, () =>
        eventStreamService.subscribePublicSolvency(publicRes(), '203.0.113.1'),
      );
      expect(eventStreamService.canOpenPublicSolvencyConnection('203.0.113.1')).toBe(false);

      unsubscribes[0]!();
      unsubscribes[0]!();

      expect(eventStreamService.getPublicSolvencyConnectionCount('203.0.113.1')).toBe(max - 1);
      expect(eventStreamService.canOpenPublicSolvencyConnection('203.0.113.1')).toBe(true);
    });

    it('keeps the total cap across many IPs', () => {
      for (let i = 0; i < 100; i += 1) {
        eventStreamService.subscribePublicSolvency(publicRes(), `198.51.100.${i}`);
      }

      expect(eventStreamService.canOpenPublicSolvencyConnection('203.0.113.9')).toBe(false);
    });
  });
});
