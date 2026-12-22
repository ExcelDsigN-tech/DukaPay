import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';

type MockQueryResult = { rows: Record<string, unknown>[]; rowCount: number };

const mockQuery: jest.MockedFunction<
  (sql: string, params?: unknown[]) => Promise<MockQueryResult>
> = jest.fn();

jest.unstable_mockModule('../db/connection.js', () => ({
  query: mockQuery,
}));

const { listUsers } = await import('../controllers/adminOpsController.js');

const createMockResponse = (): Response =>
  ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }) as unknown as Response;

const flushAsync = async (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const callListUsers = async (req: Request, res: Response): Promise<jest.Mock> => {
  const next = jest.fn();
  listUsers(req, res, next as unknown as NextFunction);
  await flushAsync();
  return next;
};

const createMockRequest = (overrides: Partial<Request> = {}): Request =>
  ({
    query: {},
    ...overrides,
  }) as unknown as Request;

describe('Admin Users Search Length Limit', () => {
  beforeEach(() => {
    mockQuery.mockClear();
  });

  it('should accept search query of 100 characters', async () => {
    const search = 'a'.repeat(100);
    mockQuery.mockResolvedValue({
      rows: [
        {
          public_key: 'GUSER1',
          display_name: 'Test User',
          email: 'user@test.com',
          phone: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          metadata: { role: 'borrower', is_suspended: false },
          last_login_at: null,
          role: 'borrower',
          is_suspended: false,
          kyc_verified: false,
          loan_count: 0,
          total_principal: '0',
          failed_login_attempts: 0,
        },
      ],
      rowCount: 1,
    });

    const req = createMockRequest({
      query: { search },
      user: { publicKey: 'GADMIN', role: 'admin' },
    });
    const res = createMockResponse();

    const next = await callListUsers(req, res);

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ users: expect.any(Array) }));
  });

  it('should reject search query of 101 characters with 400', async () => {
    const search = 'a'.repeat(101);
    const req = createMockRequest({
      query: { search },
      user: { publicKey: 'GADMIN', role: 'admin' },
    });
    const res = createMockResponse();

    const next = await callListUsers(req, res);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, errorCode: 'VALIDATION_ERROR', field: 'search' }),
    );
    expect(res.json).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('should accept request without search parameter', async () => {
    mockQuery.mockResolvedValue({
      rows: [],
      rowCount: 0,
    });

    const req = createMockRequest({
      query: {},
      user: { publicKey: 'GADMIN', role: 'admin' },
    });
    const res = createMockResponse();

    const next = await callListUsers(req, res);

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ users: expect.any(Array) }));
  });
});
