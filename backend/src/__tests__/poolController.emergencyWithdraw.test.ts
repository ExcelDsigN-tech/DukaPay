import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';

const mockBuildEmergencyWithdrawTx =
  jest.fn<
    (
      providerPublicKey: string,
      tokenAddress: string,
      shares: bigint,
    ) => Promise<{ unsignedTxXdr: string; networkPassphrase: string }>
  >();

const mockGetShares = jest.fn<() => Promise<bigint>>();
const mockBuildWithdrawTx =
  jest.fn<
    (
      provider: string,
      token: string,
      shares: bigint,
    ) => Promise<{ unsignedTxXdr: string; networkPassphrase: string }>
  >();

jest.unstable_mockModule('../services/sorobanService.js', () => ({
  sorobanService: {
    buildEmergencyWithdrawTx: mockBuildEmergencyWithdrawTx,
    getSharePrice: jest.fn(),
    getShares: mockGetShares,
    buildWithdrawTx: mockBuildWithdrawTx,
  },
}));

jest.unstable_mockModule('../db/connection.js', () => ({
  query: jest.fn(),
  getClient: jest.fn(),
}));

jest.unstable_mockModule('../services/cacheService.js', () => ({
  cacheService: {
    get: jest.fn<(...args: unknown[]) => Promise<null>>().mockResolvedValue(null),
    delete: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    set: jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
  },
}));

const { emergencyWithdrawFromPool, withdrawFromPool } =
  await import('../controllers/poolController.js');

const flushAsync = async (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const createMockResponse = (): Response =>
  ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }) as unknown as Response;

describe('emergencyWithdrawFromPool', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetShares.mockResolvedValue(5_000_000_000n);
  });

  it('builds an unsigned emergency withdraw transaction', async () => {
    mockBuildEmergencyWithdrawTx.mockResolvedValue({
      unsignedTxXdr: 'AAAAAgAAAAtlbWVyZ2VuY3lfd2l0aGRyYXc=',
      networkPassphrase: 'Test SDF Network ; September 2015',
    });

    const req = {
      body: {
        depositorPublicKey: 'GDEPOSITOR123',
        token: 'GTOKEN456',
        shares: 500,
      },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const res = createMockResponse();
    const next = jest.fn<(err?: unknown) => void>();

    emergencyWithdrawFromPool(req, res, next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildEmergencyWithdrawTx).toHaveBeenCalledWith(
      'GDEPOSITOR123',
      'GTOKEN456',
      5_000_000_000n, // 500 shares in stroops
    );
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      unsignedTxXdr: 'AAAAAgAAAAtlbWVyZ2VuY3lfd2l0aGRyYXc=',
      networkPassphrase: 'Test SDF Network ; September 2015',
    });
  });

  it('rejects when depositorPublicKey does not match JWT', async () => {
    const req = {
      body: {
        depositorPublicKey: 'GWRONGKEY',
        token: 'GTOKEN456',
        shares: 500,
      },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const res = createMockResponse();
    const next = jest.fn<(err?: unknown) => void>();

    emergencyWithdrawFromPool(req, res, next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildEmergencyWithdrawTx).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it('rejects when required fields are missing', async () => {
    const req = {
      body: { depositorPublicKey: 'GDEPOSITOR123' },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const res = createMockResponse();
    const next = jest.fn<(err?: unknown) => void>();

    emergencyWithdrawFromPool(req, res, next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildEmergencyWithdrawTx).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });
});

for (const [handler, field, builder] of [
  [withdrawFromPool, 'amount', mockBuildWithdrawTx],
  [emergencyWithdrawFromPool, 'shares', mockBuildEmergencyWithdrawTx],
] as const) {
  describe(`${field} share validation`, () => {
    beforeEach(() => {
      jest.clearAllMocks();
      builder.mockResolvedValue({ unsignedTxXdr: 'xdr', networkPassphrase: 'test' });
    });
    it.each([4_999_999_999n, 5_000_000_000n, 5_000_000_001n])(
      'checks available shares %s',
      async (available) => {
        mockGetShares.mockResolvedValue(available);
        const req = {
          body: { depositorPublicKey: 'GUSER', token: 'TOKEN', [field]: 500 },
          user: { publicKey: 'GUSER' },
        } as unknown as Request;
        const next = jest.fn();
        handler(req, createMockResponse(), next as unknown as NextFunction);
        await flushAsync();
        if (available < 5_000_000_000n) {
          expect(builder).not.toHaveBeenCalled();
          expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400, errorCode: 'INSUFFICIENT_BALANCE' }),
          );
        } else {
          expect(builder).toHaveBeenCalledWith('GUSER', 'TOKEN', 5_000_000_000n);
        }
      },
    );
    it('does not build when the balance read fails', async () => {
      mockGetShares.mockRejectedValue(new Error('RPC unavailable'));
      const req = {
        body: { depositorPublicKey: 'GUSER', token: 'TOKEN', [field]: 500 },
        user: { publicKey: 'GUSER' },
      } as unknown as Request;
      const next = jest.fn();
      handler(req, createMockResponse(), next as unknown as NextFunction);
      await flushAsync();
      expect(builder).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    });
  });
}
