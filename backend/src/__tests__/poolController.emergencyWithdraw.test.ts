import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';

const mockBuildEmergencyWithdrawTx =
  jest.fn<
    (
      providerPublicKey: string,
      tokenAddress: string,
      shares: number,
    ) => Promise<{ unsignedTxXdr: string; networkPassphrase: string }>
  >();
const mockGetShares = jest.fn<(provider: string, token?: string) => Promise<bigint>>();

jest.unstable_mockModule('../services/sorobanService.js', () => ({
  sorobanService: {
    buildEmergencyWithdrawTx: mockBuildEmergencyWithdrawTx,
    getShares: mockGetShares,
    getSharePrice: jest.fn(),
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

const { emergencyWithdrawFromPool } = await import('../controllers/poolController.js');

const flushAsync = async (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const createMockResponse = (): Response =>
  ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  }) as unknown as Response;

describe('emergencyWithdrawFromPool', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetShares.mockResolvedValue(10_000_000_000n);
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

  it('allows shares equal to the on-chain balance', async () => {
    mockGetShares.mockResolvedValue(5_000_000_000n);
    mockBuildEmergencyWithdrawTx.mockResolvedValue({
      unsignedTxXdr: 'equal',
      networkPassphrase: 'Test SDF Network ; September 2015',
    });
    const req = {
      body: { depositorPublicKey: 'GDEPOSITOR123', token: 'GTOKEN456', shares: 500 },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const res = createMockResponse();
    const next = jest.fn<(err?: unknown) => void>();

    emergencyWithdrawFromPool(req, res, next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildEmergencyWithdrawTx).toHaveBeenCalled();
  });

  it('rejects shares above the on-chain balance', async () => {
    mockGetShares.mockResolvedValue(4_999_999_999n);
    const req = {
      body: { depositorPublicKey: 'GDEPOSITOR123', token: 'GTOKEN456', shares: 500 },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const next = jest.fn<(err?: unknown) => void>();

    emergencyWithdrawFromPool(req, createMockResponse(), next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildEmergencyWithdrawTx).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, errorCode: 'INSUFFICIENT_BALANCE' }),
    );
  });

  it('does not build when the share read fails', async () => {
    mockGetShares.mockRejectedValue(new Error('RPC unavailable'));
    const req = {
      body: { depositorPublicKey: 'GDEPOSITOR123', token: 'GTOKEN456', shares: 500 },
      user: { publicKey: 'GDEPOSITOR123' },
    } as unknown as Request;
    const next = jest.fn<(err?: unknown) => void>();

    emergencyWithdrawFromPool(req, createMockResponse(), next as unknown as NextFunction);
    await flushAsync();

    expect(mockBuildEmergencyWithdrawTx).not.toHaveBeenCalled();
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
