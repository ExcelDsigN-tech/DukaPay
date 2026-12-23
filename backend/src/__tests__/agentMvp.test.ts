/**
 * Agent MVP (#775): the registry needs operator auth on `register`, so only the
 * configured operator may build a registration, and the backend signs only the
 * operator's own auth entry in the returned XDR.
 */
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import express, { type Request, type Response, type NextFunction } from 'express';
import request from 'supertest';
import {
  Account,
  Address,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';

const OPERATOR = Keypair.random();
const OTHER_ADMIN = Keypair.random().publicKey();
const AGENT = Keypair.random().publicKey();
const OTHER_AGENT = Keypair.random().publicKey();
const BORROWER = Keypair.random().publicKey();
const mockDbQuery = jest.fn(
  async (_sql: string, _params?: unknown[]) =>
    ({ rows: [] as Record<string, unknown>[], rowCount: 0 }) as {
      rows: Record<string, unknown>[];
      rowCount: number;
    },
);
const mockCacheGet = jest.fn(async (_key: string) => null as unknown);
const mockCacheSet = jest.fn(async (_key: string, _value: unknown, _ttl?: number) => {});

process.env.JWT_SECRET = 'test-jwt-secret-min-32-chars-long!!';
process.env.ADMIN_WALLETS = `${OPERATOR.publicKey()},${OTHER_ADMIN}`;
process.env.AGENT_WALLETS = `${AGENT},${OTHER_AGENT}`;
process.env.AGENT_OPERATOR_PUBLIC_KEY = OPERATOR.publicKey();
process.env.AGENT_OPERATOR_SECRET = OPERATOR.secret();
process.env.AGENT_REGISTRY_CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));
process.env.AGENT_VAULT_CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 8));

function addressAuth(publicKey: string): xdr.SorobanAuthorizationEntry {
  return new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: Address.fromString(publicKey).toScAddress(),
        nonce: xdr.Int64.fromString('1'),
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        new xdr.InvokeContractArgs({
          contractAddress: Address.fromString(
            process.env.AGENT_REGISTRY_CONTRACT_ID as string,
          ).toScAddress(),
          functionName: 'register',
          args: [],
        }),
      ),
      subInvocations: [],
    }),
  });
}

// Stand-in for simulation: attach the auth entries the registry asks for.
jest.unstable_mockModule('../config/stellar.js', () => ({
  createSorobanRpcServer: () => ({
    getAccount: async (key: string) => new Account(key, '1'),
    getLatestLedger: async () => ({ sequence: 100 }),
    prepareTransaction: async (tx: { toEnvelope: () => xdr.TransactionEnvelope }) => {
      const envelope = tx.toEnvelope();
      envelope
        .v1()
        .tx()
        .operations()[0]
        .body()
        .invokeHostFunctionOp()
        .auth([addressAuth(OPERATOR.publicKey()), addressAuth(BORROWER)]);
      return TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
    },
  }),
  getStellarNetworkPassphrase: () => Networks.TESTNET,
  getStellarRpcUrl: () => 'http://localhost:8000',
}));

jest.unstable_mockModule('../db/connection.js', () => ({
  default: { query: mockDbQuery },
  query: mockDbQuery,
  getClient: jest.fn(async () => ({ query: mockDbQuery, release: jest.fn() })),
}));

jest.unstable_mockModule('../services/cacheService.js', () => ({
  cacheService: {
    get: mockCacheGet,
    set: mockCacheSet,
    delete: jest.fn(async () => {}),
  },
}));

const { default: agentRoutes } = await import('../routes/agentRoutes.js');
const { errorHandler } = await import('../middleware/errorHandler.js');
const { generateJwtToken } = await import('../services/authService.js');
const { sorobanService } = await import('../services/sorobanService.js');
const { setPauseState } = await import('../middleware/pauseGuard.js');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/agents', agentRoutes);
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    errorHandler(err, req, res, next);
  });
  return app;
}

const body = {
  agentPublicKey: AGENT,
  kycRef: 'KYC1',
  region: 'LAGOS',
  bond: '100',
  licenseExpiry: String(Math.floor(Date.now() / 1000) + 86_400),
};

function register(caller: string) {
  return request(buildApp())
    .post('/api/agents/register')
    .set('Authorization', `Bearer ${generateJwtToken(caller)}`)
    .send(body);
}

function agentAction(caller: string, method: 'activate' | 'top-up-bond') {
  const req = request(buildApp())
    .post(`/api/agents/${AGENT}/${method}`)
    .auth(generateJwtToken(caller), { type: 'bearer' });
  return method === 'top-up-bond' ? req.send({ amount: '25' }) : req.send({});
}

function vaultAction(caller: string, route: string, agentPublicKey = AGENT) {
  return request(buildApp())
    .post(`/api/agents/vault/${route}`)
    .set('Authorization', `Bearer ${generateJwtToken(caller)}`)
    .send({ agentPublicKey, amount: '1.5' });
}

describe('POST /api/agents/register', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['the agent registering itself', AGENT],
    ['a borrower', BORROWER],
    ['an admin that is not the operator', OTHER_ADMIN],
  ])('returns 403 for %s', async (_label, caller) => {
    const res = await register(caller);
    expect(res.status).toBe(403);
  });

  it('signs only the operator auth entry for the operator', async () => {
    const res = await register(OPERATOR.publicKey());
    expect(res.status).toBe(200);

    const tx = TransactionBuilder.fromXDR(res.body.unsignedTxXdr, Networks.TESTNET);
    const auth = tx.toEnvelope().v1().tx().operations()[0].body().invokeHostFunctionOp().auth();
    const signature = (entry: xdr.SorobanAuthorizationEntry) =>
      entry.credentials().address().signature().switch();

    expect(signature(auth[0])).not.toBe(xdr.ScValType.scvVoid());
    expect(signature(auth[1])).toBe(xdr.ScValType.scvVoid());
  });
});

describe('agent activation and bond routes', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(['activate', 'top-up-bond'] as const)(
    'builds the %s transaction for the configured operator',
    async (action) => {
      const response = await agentAction(OPERATOR.publicKey(), action);
      expect(response.status).toBe(200);
      expect(typeof response.body.unsignedTxXdr).toBe('string');
    },
  );

  it.each(['activate', 'top-up-bond'] as const)(
    'returns 403 for a non-operator admin on %s',
    async (action) => {
      const response = await agentAction(OTHER_ADMIN, action);
      expect(response.status).toBe(403);
    },
  );
});

describe('POST /api/agents/vault', () => {
  it.each([
    ['deposit-collateral', 'deposit_collateral', AGENT],
    ['withdraw-collateral', 'withdraw_collateral', AGENT],
    ['burn-float', 'burn_float', AGENT],
    ['mint-float', 'mint_float', OPERATOR.publicKey()],
  ])('builds %s', async (route, functionName, caller) => {
    const res = await vaultAction(caller, route);
    expect(res.status).toBe(200);

    const tx = TransactionBuilder.fromXDR(res.body.unsignedTxXdr, Networks.TESTNET);
    const op = tx.operations[0] as unknown as { func: xdr.HostFunction };
    expect(op.func.invokeContract().functionName().toString()).toBe(functionName);
  });

  it('returns 403 when an admin that is not the operator builds a cash-in', async () => {
    const res = await vaultAction(OTHER_ADMIN, 'mint-float');
    expect(res.status).toBe(403);
  });

  it('returns 403 when an agent builds an action for another wallet', async () => {
    const res = await vaultAction(AGENT, 'deposit-collateral', OTHER_AGENT);
    expect(res.status).toBe(403);
  });

  it('maps vault contract errors to machine-readable codes', async () => {
    const { sorobanService } = await import('../services/sorobanService.js');
    const spy = jest
      .spyOn(sorobanService, 'buildAgentVaultTx')
      .mockRejectedValueOnce(new Error('HostError: SolvencyViolated'));

    const res = await vaultAction(AGENT, 'deposit-collateral');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SOLVENCY_VIOLATED');
    spy.mockRestore();
  });

  describe('circuit breaker', () => {
    afterEach(async () => {
      await setPauseState(false, [], 'test reset');
    });

    it('blocks collateral actions with "Circuit breaker tripped" when the breaker is tripped', async () => {
      await setPauseState(true, [], 'test breaker');
      const spy = jest.spyOn(sorobanService, 'buildAgentVaultTx');

      const res = await vaultAction(AGENT, 'withdraw-collateral');

      expect(res.status).toBe(503);
      expect(res.body.message).toBe('Circuit breaker tripped');
      expect(res.body.error.message).toBe('Circuit breaker tripped');
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('allows collateral actions when the breaker is not tripped', async () => {
      await setPauseState(false, [], 'test reset');

      const res = await vaultAction(AGENT, 'deposit-collateral');

      expect(res.status).toBe(200);
    });

    it('maps an on-chain CircuitBreakerTripped error to the breaker message', async () => {
      await setPauseState(false, [], 'test reset');
      const spy = jest
        .spyOn(sorobanService, 'buildAgentVaultTx')
        .mockRejectedValueOnce(new Error('HostError: CircuitBreakerTripped'));

      const res = await vaultAction(AGENT, 'deposit-collateral');

      expect(res.status).toBe(503);
      expect(res.body.error.message).toBe('Circuit breaker tripped');
      spy.mockRestore();
    });
  });
});

describe('GET /api/agents/solvency', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['holds', true, '10000000'],
    ['is violated', false, '25000000'],
  ] as const)('reports contract invariant when it %s', async (_label, holds, floatStroops) => {
    mockDbQuery.mockResolvedValueOnce({
      rows: [{ agent_address: AGENT, collateral_balance: '20000000' }],
      rowCount: 1,
    });
    const invariantCheck = jest
      .spyOn(sorobanService, 'checkAgentVaultInvariants')
      .mockResolvedValueOnce([
        {
          agentPublicKey: AGENT,
          holds,
          floatStroops: BigInt(floatStroops),
          maxAllowedStroops: 20_000_000n,
        },
      ]);

    const res = await request(buildApp()).get('/api/agents/solvency');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      source: 'contract',
      agents: [
        {
          agentPublicKey: AGENT,
          collateral: 2,
          float: Number(BigInt(floatStroops)) / 10_000_000,
          maxAllowed: 2,
          holds,
        },
      ],
      totals: {
        collateral: 2,
        float: Number(BigInt(floatStroops)) / 10_000_000,
        maxAllowed: 2,
        holds,
      },
    });
    expect(invariantCheck).toHaveBeenCalledWith([AGENT]);
    expect(mockDbQuery.mock.calls[0][0]).not.toContain('haircut_bps');
    expect(mockCacheSet).toHaveBeenCalledWith(
      'agents:solvency',
      expect.objectContaining({ agents: expect.any(Array) }),
      30,
    );
  });

  it('returns empty totals without simulating when there are no active agents', async () => {
    const invariantCheck = jest.spyOn(sorobanService, 'checkAgentVaultInvariants');

    const res = await request(buildApp()).get('/api/agents/solvency');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      source: 'contract',
      agents: [],
      totals: { collateral: 0, float: 0, maxAllowed: 0, holds: true },
    });
    expect(invariantCheck).not.toHaveBeenCalled();
    expect(mockCacheSet).toHaveBeenCalledWith(
      'agents:solvency',
      expect.objectContaining({ agents: [] }),
      30,
    );
  });
});

describe('agent dashboard vault data', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('total_float')) {
        return {
          rows: [{ total_float: '0', total_withdrawn: '0', deposit_count: '0' }],
          rowCount: 1,
        };
      }
      if (sql.includes("event_type = 'LoanRepaid' AND created_at")) {
        return { rows: [{ daily: '0', weekly: '0', monthly: '0', total: '0' }], rowCount: 1 };
      }
      if (sql.includes('total_loans')) {
        return {
          rows: [
            {
              total_loans: '0',
              active_loans: '0',
              defaulted_loans: '0',
              total_outstanding: '0',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('settlement_count')) {
        return { rows: [{ settlement_count: '0', total_value: '0' }], rowCount: 1 };
      }
      if (sql.includes('total_collateral')) {
        return { rows: [{ total_collateral: '0', total_debt: '0' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
  });

  it('uses the contract vault haircut and balances instead of database projections', async () => {
    const vaultRead = jest.spyOn(sorobanService, 'getAgentVaultOnChain').mockResolvedValueOnce({
      collateralStroops: 20_000_000n,
      floatStroops: 10_000_000n,
      haircutBps: 7_500,
      lastSettled: 0n,
    });

    const response = await request(buildApp())
      .get('/api/agents/dashboard')
      .set('Authorization', `Bearer ${generateJwtToken(AGENT)}`);

    expect(response.status).toBe(200);
    expect(response.body.vault).toEqual({
      available: true,
      collateral: 2,
      float: 1,
      maxFloat: 1.5,
      headroom: 0.5,
      haircutBps: 7_500,
    });
    expect(vaultRead).toHaveBeenCalledWith(AGENT);
    expect(mockDbQuery.mock.calls.some(([sql]) => sql.includes('agent_vaults'))).toBe(false);
  });

  it('still returns the dashboard when the contract vault read fails', async () => {
    jest
      .spyOn(sorobanService, 'getAgentVaultOnChain')
      .mockRejectedValueOnce(new Error('RPC unavailable'));

    const response = await request(buildApp())
      .get('/api/agents/dashboard')
      .set('Authorization', `Bearer ${generateJwtToken(AGENT)}`);

    expect(response.status).toBe(200);
    expect(response.body.agentPublicKey).toBe(AGENT);
    expect(response.body.vault).toEqual({
      available: false,
      collateral: 0,
      float: 0,
      maxFloat: 0,
      headroom: 0,
      haircutBps: 0,
    });
  });
});
