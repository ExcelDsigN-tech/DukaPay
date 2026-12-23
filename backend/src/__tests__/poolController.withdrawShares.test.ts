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
const mockGetShares = jest.fn<(provider: string, token?: string) => Promise<bigint>>();

jest.unstable_mockModule('../services/sorobanService.js', () => ({
  sorobanService: {
    buildWithdrawTx: mockBuildWithdrawTx,
    getShares: mockGetShares,
  },
}));

jest.unstable_mockModule('../db/connection.js', () => ({
  query: jest.fn(),
  getClient: jest.fn(),
}));

jest.unstable_mockModule('../services/cacheService.js', () => ({
  cacheService: {
    get: jest.fn<(...args: unknown[]) => Promise<null>>().mockResolvedValue(null),
    set: jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
  },
}));

const { withdrawFromPool } = await import('../controllers/poolController.js');

const flushAsync = async (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const createMockResponse = (): Response =>
  ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }) as unknown as Response;

describe('withdrawFromPool share balance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ['over', 501, 5_000_000_000n, false],
    ['exact', 500, 5_000_000_000n, true],
    ['under', 499, 5_000_000_000n, true],
  ])('handles %s balance', async (_case, amount, available, builds) => {
    mockGetShares.mockResolvedValue(available);
    mockBuildWithdrawTx.mockResolvedValue({
      unsignedTxXdr: 'unsigned',
      networkPassphrase: 'Test SDF Network ; September 2015',
    });
    const req = {
      body: { depositorPublicKey: 'GDEPOSITOR123', token: 'GTOKEN456', amount },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const next = jest.fn<(err?: unknown) => void>();

    withdrawFromPool(req, createMockResponse(), next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildWithdrawTx.mock.calls.length > 0).toBe(builds);
  });

  it('does not build when the share read fails', async () => {
    mockGetShares.mockRejectedValue(new Error('RPC unavailable'));
    const req = {
      body: { depositorPublicKey: 'GDEPOSITOR123', token: 'GTOKEN456', amount: 500 },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const next = jest.fn<(err?: unknown) => void>();

    withdrawFromPool(req, createMockResponse(), next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildWithdrawTx).not.toHaveBeenCalled();
  });
});
