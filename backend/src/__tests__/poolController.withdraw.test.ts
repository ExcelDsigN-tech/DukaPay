import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';

const mockBuildWithdrawTx =
  jest.fn<
    (
      providerPublicKey: string,
      tokenAddress: string,
      shares: bigint,
    ) => Promise<{ unsignedTxXdr: string; networkPassphrase: string }>
  >();

jest.unstable_mockModule('../services/sorobanService.js', () => ({
  sorobanService: {
    buildWithdrawTx: mockBuildWithdrawTx,
    getSharePrice: jest.fn(),
  },
}));

const mockQuery =
  jest.fn<
    (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[]; rowCount: number }>
  >();

jest.unstable_mockModule('../db/connection.js', () => ({
  query: mockQuery,
  getClient: jest.fn(),
}));

jest.unstable_mockModule('../services/cacheService.js', () => ({
  cacheService: {
    get: jest.fn<(...args: unknown[]) => Promise<null>>().mockResolvedValue(null),
    set: jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
    delete: jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
  },
}));

const { withdrawFromPool } = await import('../controllers/poolController.js');

const flushAsync = async (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const createMockResponse = (): Response =>
  ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }) as unknown as Response;

describe('withdrawFromPool', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('builds an unsigned withdraw transaction when the amount is within balance', async () => {
    // Depositor holds 6,000 shares (stroops) — comfortably above the 500 requested.
    mockQuery.mockResolvedValue({ rows: [{ balance: '60000000000' }], rowCount: 1 });
    mockBuildWithdrawTx.mockResolvedValue({
      unsignedTxXdr: 'AAAAAgAAAAt3aXRoZHJhdw==',
      networkPassphrase: 'Test SDF Network ; September 2015',
    });

    const req = {
      body: {
        depositorPublicKey: 'GDEPOSITOR123',
        token: 'GTOKEN456',
        amount: 500,
      },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const res = createMockResponse();
    const next = jest.fn<(err?: unknown) => void>();

    withdrawFromPool(req, res, next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildWithdrawTx).toHaveBeenCalledWith(
      'GDEPOSITOR123',
      'GTOKEN456',
      5_000_000_000n, // 500 shares in stroops
    );
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      unsignedTxXdr: 'AAAAAgAAAAt3aXRoZHJhdw==',
      networkPassphrase: 'Test SDF Network ; September 2015',
    });
  });

  it('rejects a withdrawal larger than the available pool balance', async () => {
    // Depositor holds only 100 shares, but asks to withdraw 500.
    mockQuery.mockResolvedValue({ rows: [{ balance: '1000000000' }], rowCount: 1 });

    const req = {
      body: {
        depositorPublicKey: 'GDEPOSITOR123',
        token: 'GTOKEN456',
        amount: 500,
      },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const res = createMockResponse();
    const next = jest.fn<(err?: unknown) => void>();

    withdrawFromPool(req, res, next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildWithdrawTx).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: expect.stringContaining('exceeds your available pool balance'),
      }),
    );
  });
});
