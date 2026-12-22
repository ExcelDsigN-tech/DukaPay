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

const callListUsers = async (query: Record<string, unknown>) => {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;
  const next = jest.fn();
  listUsers({ query } as unknown as Request, res, next as unknown as NextFunction);
  await new Promise((resolve) => setImmediate(resolve));
  return { res, next };
};

describe('Admin users pagination', () => {
  beforeEach(() => {
    mockQuery.mockReset();
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  it.each([
    ['limit', 'abc'],
    ['limit', '-1'],
    ['limit', '1.5'],
    ['limit', ''],
    ['limit', ['10', '20']],
    ['offset', 'abc'],
    ['offset', '-1'],
    ['offset', '1.5'],
    ['offset', '99999999999999999999'],
  ])('rejects %s=%p with 400 before querying', async (field, value) => {
    const { res, next } = await callListUsers({ [field]: value });

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, errorCode: 'VALIDATION_ERROR', field }),
    );
    expect(res.json).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it.each([
    [{ limit: '25', offset: '75' }, 25, 75],
    [{}, 50, 0],
    [{ limit: '500' }, 200, 0],
  ])('passes %p to the query as limit %i, offset %i', async (query, limit, offset) => {
    const { res, next } = await callListUsers(query);

    expect(next).not.toHaveBeenCalled();
    expect(mockQuery.mock.calls[0]?.[1]).toEqual([limit, offset]);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ limit, offset }));
  });
});
