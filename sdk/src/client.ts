import { HttpClient, type HttpClientOptions } from './http.js';
import {
  AgentsResource,
  AuthResource,
  LoansResource,
  NotificationsResource,
  PrivacyResource,
  PoolResource,
  RemittanceResource,
  ScoresResource,
} from './resources.js';
import type { NotificationPreferences, Session, SimulationResult } from './types.js';
import { DukaPayError } from './errors.js';
import { assertWallet, type StellarNetwork, type WalletAdapter } from './wallet/index.js';

export interface DukaPayClientOptions {
  /** API base URL, e.g. https://your-backend.example */
  baseUrl: string;
  /** Stellar network the API is bound to. Defaults to 'testnet'. */
  network?: StellarNetwork;
  /** Optional wallet adapter for `loginWithWallet` / `signAndSubmit`. */
  wallet?: WalletAdapter;
  /** Pre-existing session token. */
  token?: string;
  /** Advanced HTTP tuning. */
  http?: Partial<Omit<HttpClientOptions, 'baseUrl' | 'token'>>;
  /** Called whenever the session changes (login, logout, refresh). */
  onSession?: (session: Session | null) => void;
}

/**
 * The main entry point. Typed access to every DukaPay API resource plus a
 * one-call wallet login flow.
 *
 * ```ts
 * const client = new DukaPayClient({ baseUrl, wallet: new FreighterAdapter() });
 * await client.loginWithWallet();
 * const { loans } = await client.loans.list({ borrower: await client.address()! });
 * ```
 */
export class DukaPayClient {
  readonly http: HttpClient;
  readonly network: StellarNetwork;
  readonly auth: AuthResource;
  readonly loans: LoansResource;
  readonly pool: PoolResource;
  readonly scores: ScoresResource;
  readonly remittance: RemittanceResource;
  readonly agents: AgentsResource;
  readonly notifications: NotificationsResource;
  readonly privacy: PrivacyResource;

  private session: Session | null = null;
  private wallet?: WalletAdapter;
  private readonly onSession?: (s: Session | null) => void;

  constructor(opts: DukaPayClientOptions) {
    this.network = opts.network ?? 'testnet';
    this.wallet = opts.wallet;
    this.onSession = opts.onSession;
    this.http = new HttpClient({
      baseUrl: opts.baseUrl,
      token: () => this.session?.token,
      onUnauthorized: async () => {
        if (!this.session?.refreshToken) return null;
        return this.refreshSession();
      },
      ...opts.http,
    });
    if (opts.token) this.session = { token: opts.token } as Session;

    this.auth = new AuthResource(this.http);
    this.loans = new LoansResource(this.http);
    this.pool = new PoolResource(this.http);
    this.scores = new ScoresResource(this.http);
    this.remittance = new RemittanceResource(this.http);
    this.agents = new AgentsResource(this.http);
    this.notifications = new NotificationsResource(this.http);
    this.privacy = new PrivacyResource(this.http);
  }

  // ── Session ────────────────────────────────────────────────────────────────

  getSession(): Session | null {
    return this.session;
  }

  setSession(session: Session | null): void {
    this.session = session;
    this.onSession?.(session);
  }

  setWallet(wallet: WalletAdapter | undefined): void {
    this.wallet = wallet;
  }

  /** Connect the wallet without authenticating against the API. */
  async connectWallet(): Promise<string> {
    assertWallet(this.wallet);
    return this.wallet.connect();
  }

  isAuthenticated(): boolean {
    return Boolean(this.session?.token);
  }

  /**
   * Rotates the access and refresh tokens with the stored refresh token,
   * keeping the rest of the session (address, scopes, notification
   * preferences). Clears the session if the refresh fails.
   */
  async refresh(): Promise<Session> {
    const session = await this.refreshSession();
    await this.attachNotificationPreferences();
    return this.session ?? session;
  }

  async address(): Promise<string | null> {
    if (this.session?.address) return this.session.address;
    return this.wallet ? this.wallet.getAddress() : null;
  }

  /** Full wallet login: connect → challenge → sign → login. Idempotent-ish. */
  async loginWithWallet(): Promise<Session> {
    assertWallet(this.wallet);
    try {
      const address = (await this.wallet.getAddress()) ?? (await this.wallet.connect());
      const { message } = await this.auth.challenge(address);
      const { signature } = await this.wallet.signMessage(message);
      const session = await this.auth.login({ publicKey: address, message, signature });
      this.setSession(session);
      await this.attachNotificationPreferences();
      return this.session ?? session;
    } catch (error) {
      this.setSession(null);
      await this.wallet.disconnect().catch(() => {});
      throw error;
    }
  }

  async logout(): Promise<void> {
    try {
      if (this.session?.token) await this.auth.logout();
    } finally {
      this.setSession(null);
      await this.wallet?.disconnect().catch(() => {});
    }
  }

  /**
   * Rotates the tokens and merges the result over the current session, so
   * fields the refresh response omits (address, scopes, notification
   * preferences) survive. Clears the session if the refresh fails.
   */
  private async refreshSession(): Promise<Session> {
    const refreshToken = this.session?.refreshToken;
    if (!refreshToken) {
      throw new DukaPayError('No refresh token available; log in again', { status: 401 });
    }
    try {
      const refreshed = await this.auth.refresh(refreshToken);
      const merged: Session = { ...this.session, ...refreshed };
      this.setSession(merged);
      return merged;
    } catch (err) {
      // A failed refresh ends the session rather than leaving a dead token.
      this.setSession(null);
      throw err;
    }
  }

  /**
   * Fetches the wallet's notification preferences and stores them on the
   * session. Best-effort: a failure must not undo a successful login/refresh.
   */
  private async attachNotificationPreferences(): Promise<void> {
    if (!this.session || this.session.notificationPreferences != null) return;
    let preferences: NotificationPreferences | null = null;
    try {
      preferences = await this.notifications.getPreferences();
    } catch {
      return;
    }
    if (preferences && this.session) {
      this.setSession({ ...this.session, notificationPreferences: preferences });
    }
  }

  // ── Transactions ───────────────────────────────────────────────────────────

  /**
   * Simulate a transaction before signing to catch errors early.
   * Returns estimated fees and success status.
   */
  async simulate(unsigned: { xdr: string }): Promise<SimulationResult> {
    const result = await this.http.post<SimulationResult>(
      '/transactions/simulate',
      { xdr: unsigned.xdr },
    );
    return result;
  }

  /**
   * Sign an unsigned XDR with the connected wallet and hand the signed XDR to a
   * submitter (typically one of the resource `submit*` calls).
   * Optionally simulates the transaction first unless skipSimulation is true.
   */
  async signAndSubmit<T>(
    unsigned: { xdr: string },
    submit: (signedXdr: string) => Promise<T>,
    opts?: { skipSimulation?: boolean },
  ): Promise<T> {
    assertWallet(this.wallet);
    if (!opts?.skipSimulation) {
      await this.simulate(unsigned);
    }
    const signedXdr = await this.wallet.signTransaction(unsigned.xdr, { network: this.network });
    return submit(signedXdr);
  }
}
