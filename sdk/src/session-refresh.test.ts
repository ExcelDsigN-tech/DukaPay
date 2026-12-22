import { describe, expect, it, vi } from 'vitest';
import { DukaPayClient } from './client.js';
import { DukaPayError } from './errors.js';
import { HttpClient } from './http.js';
import type { NotificationPreferences, Session } from './types.js';
import type { WalletAdapter } from './wallet/index.js';

const ADDRESS = 'GDZST3XVCDTUJ76ZAV2HA72KYRF5KKDTDQH2CBLFGEXU5PZC3T7KRMHQ';

const SESSION: Session = {
  token: 'access-token',
  refreshToken: 'refresh-token',
  expiresAt: '2099-01-01T00:00:00.000Z',
  address: ADDRESS,
  scopes: [],
};

const PREFERENCES: NotificationPreferences = {
  emailEnabled: true,
  smsEnabled: false,
  phone: null,
  inAppEnabled: true,
  perTypeOverrides: { 'loan.approved': true },
};

function makeWallet(): WalletAdapter {
  return {
    id: 'test',
    name: 'Test Wallet',
    isAvailable: async () => true,
    connect: async () => ADDRESS,
    disconnect: async () => {},
    getAddress: async () => ADDRESS,
    getNetwork: async () => 'testnet',
    signMessage: async () => ({ signature: 'signature', address: ADDRESS }),
    signTransaction: async (xdr: string) => xdr,
  };
}

function json(status: number, body: unknown = { message: 'unauthorized' }): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: { 'content-type': 'application/json' },
  });
}

describe('401 session refresh', () => {
  it('triggers exactly one refresh and one retry', async () => {
    let token = 'stale';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const onUnauthorized = vi.fn(async () => {
      token = 'fresh';
      return { token };
    });
    const http = new HttpClient({
      baseUrl: 'https://api.example',
      token: () => token,
      onUnauthorized,
      fetch: fetchMock,
      timeoutMs: 1_000,
    });

    await expect(http.get('/me')).resolves.toEqual({ ok: true });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: 'Bearer fresh' }),
      }),
    );
  });

  it('shares one refresh call across concurrent 401s', async () => {
    let calls = 0;
    let release: (value: { token: string }) => void = () => {};
    const refreshGate = new Promise<{ token: string }>((resolve) => {
      release = resolve;
    });
    const onUnauthorized = vi.fn(() => refreshGate);
    const fetchMock = vi.fn(async () => {
      calls += 1;
      return calls <= 2 ? json(401) : json(200, { ok: true });
    });
    const http = new HttpClient({
      baseUrl: 'https://api.example',
      token: 'stale',
      onUnauthorized,
      fetch: fetchMock,
      timeoutMs: 1_000,
    });

    const pending = Promise.all([http.get('/a'), http.get('/b')]);
    await vi.waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    release({ token: 'fresh' });

    await expect(pending).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('clears the session when refresh fails', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) return json(401, { message: 'refresh rejected' });
      return json(401, { message: 'expired' });
    });
    const onSession = vi.fn();
    const client = new DukaPayClient({
      baseUrl: 'https://api.example',
      onSession,
      http: { fetch: fetchMock, timeoutMs: 1_000 },
    });
    client.setSession(SESSION);

    await expect(client.http.get('/me')).rejects.toBeInstanceOf(DukaPayError);
    expect(client.getSession()).toBeNull();
    expect(onSession).toHaveBeenCalledWith(null);
  });

  it('does not hang when /auth/refresh itself returns 401', async () => {
    const fetchMock = vi.fn(async () => json(401, { message: 'refresh rejected' }));
    const client = new DukaPayClient({
      baseUrl: 'https://api.example',
      http: { fetch: fetchMock, timeoutMs: 5_000 },
    });
    client.setSession(SESSION);

    const outcome = await Promise.race([
      client.http.get('/me').then(
        () => 'resolved',
        (error: unknown) => error,
      ),
      new Promise<string>((resolve) => setTimeout(() => resolve('hung'), 400)),
    ]);

    expect(outcome).not.toBe('hung');
    expect(outcome).toBeInstanceOf(DukaPayError);
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual(
      expect.arrayContaining([expect.stringContaining('/auth/refresh')]),
    );
    const refreshCalls = fetchMock.mock.calls.filter(([input]) => String(input).includes('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
  });
});

describe('notification preferences across sessions', () => {
  it('attaches notification preferences after wallet login', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/challenge')) return json(200, { message: 'sign me' });
      if (url.includes('/auth/login')) return json(200, SESSION);
      if (url.includes('/notifications/preferences')) return json(200, PREFERENCES);
      return json(404, { message: 'not found' });
    });
    const client = new DukaPayClient({
      baseUrl: 'https://api.example',
      wallet: makeWallet(),
      http: { fetch: fetchMock, timeoutMs: 1_000 },
    });

    const session = await client.loginWithWallet();

    expect(session.notificationPreferences).toEqual(PREFERENCES);
    expect(client.getSession()?.notificationPreferences).toEqual(PREFERENCES);
  });

  it('keeps notification preferences across an explicit refresh', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) return json(200, { ...SESSION, token: 'new-access' });
      if (url.includes('/notifications/preferences')) return json(200, PREFERENCES);
      return json(404, { message: 'not found' });
    });
    const client = new DukaPayClient({
      baseUrl: 'https://api.example',
      http: { fetch: fetchMock, timeoutMs: 1_000 },
    });
    client.setSession({ ...SESSION, notificationPreferences: PREFERENCES });

    const session = await client.refresh();

    expect(session.token).toBe('new-access');
    expect(session.notificationPreferences).toEqual(PREFERENCES);
    const preferenceCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/notifications/preferences'),
    );
    expect(preferenceCalls).toHaveLength(0);
  });

  it('keeps notification preferences across an automatic 401 refresh', async () => {
    let requests = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) return json(200, { ...SESSION, token: 'fresh' });
      if (url.includes('/me')) {
        requests += 1;
        return requests === 1 ? json(401) : json(200, { ok: true });
      }
      return json(404, { message: 'not found' });
    });
    const client = new DukaPayClient({
      baseUrl: 'https://api.example',
      http: { fetch: fetchMock, timeoutMs: 1_000 },
    });
    client.setSession({ ...SESSION, notificationPreferences: PREFERENCES });

    await client.http.get('/me');

    expect(client.getSession()?.notificationPreferences).toEqual(PREFERENCES);
  });
});
