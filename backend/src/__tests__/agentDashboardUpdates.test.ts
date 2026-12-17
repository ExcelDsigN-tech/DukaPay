import { jest, describe, it, expect, beforeEach } from '@jest/globals';

type MockQueryResult = { rows: Record<string, unknown>[] };

const mockQuery = jest.fn<(text: string, params?: unknown[]) => Promise<MockQueryResult>>();
const mockPublish = jest.fn<(event: unknown) => Promise<void>>();
const mockCacheGet = jest.fn<(key: string) => Promise<unknown>>();
const mockContextLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.unstable_mockModule('../db/connection.js', () => ({
  default: { query: mockQuery },
  query: mockQuery,
  getClient: jest.fn(),
  closePool: jest.fn(),
  withTransaction: jest.fn(),
}));

jest.unstable_mockModule('../services/pubsubService.js', () => ({
  pubsubService: { publish: mockPublish },
}));

jest.unstable_mockModule('../services/cacheService.js', () => ({
  cacheService: { get: mockCacheGet },
}));

jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { withContext: () => mockContextLogger, debug: jest.fn() },
}));

const { publishAgentDashboardUpdates } = await import('../services/agentDashboardUpdates.js');

const STROOPS = 10_000_000;

// Each agent's queries return amounts derived from its index so a summary can
// only match the agent it was built for.
const agentQueryResult = (agents: string[], text: string, params?: unknown[]): MockQueryResult => {
  if (text.includes('FROM user_profiles')) {
    return { rows: agents.map((public_key) => ({ public_key })) };
  }
  const n = agents.indexOf(params?.[0] as string) + 1;
  if (text.includes("event_type IN ('Deposit', 'Withdraw')")) {
    return {
      rows: [{ total_float: String(n * 100 * STROOPS), total_withdrawn: String(n * STROOPS) }],
    };
  }
  if (text.includes("event_type = 'LoanRepaid'")) {
    return {
      rows: [
        {
          daily: String(n * STROOPS),
          weekly: String(n * 2 * STROOPS),
          monthly: String(n * 3 * STROOPS),
        },
      ],
    };
  }
  return { rows: [{ total_loans: n, active_loans: n, defaulted_loans: 0 }] };
};

const publishedEvents = () =>
  mockPublish.mock.calls.map(
    ([event]) =>
      event as {
        type: string;
        agentPublicKey: string;
        data: {
          agentPublicKey: string;
          floatUtilization: { totalFloat: number };
          earnings: { daily: number };
          borrowerPortfolio: { totalLoans: number };
        };
      },
  );

describe('publishAgentDashboardUpdates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
    mockCacheGet.mockResolvedValue(null);
    mockPublish.mockResolvedValue(undefined);
  });

  it('skips suspended users when listing agents', async () => {
    mockQuery.mockImplementation(async (text, params) => agentQueryResult([], text, params));

    await publishAgentDashboardUpdates();

    const [agentListSql] = mockQuery.mock.calls[0]!;
    expect(agentListSql).toContain("metadata->>'is_suspended' IS DISTINCT FROM 'true'");
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('publishes only the agents the listing returned', async () => {
    const agents = ['GACTIVE_ONE', 'GACTIVE_TWO'];
    mockQuery.mockImplementation(async (text, params) => agentQueryResult(agents, text, params));

    await publishAgentDashboardUpdates();

    expect(
      publishedEvents()
        .map((e) => e.agentPublicKey)
        .sort(),
    ).toEqual([...agents].sort());
  });

  it('gives each agent its own summary', async () => {
    const agents = ['GAGENT_A', 'GAGENT_B', 'GAGENT_C'];
    mockQuery.mockImplementation(async (text, params) => agentQueryResult(agents, text, params));

    await publishAgentDashboardUpdates();

    const events = publishedEvents();
    expect(events).toHaveLength(agents.length);
    for (const event of events) {
      const n = agents.indexOf(event.agentPublicKey) + 1;
      expect(event.type).toBe('agent_dashboard_update');
      expect(event.data.agentPublicKey).toBe(event.agentPublicKey);
      expect(event.data.floatUtilization.totalFloat).toBe(n * 100);
      expect(event.data.earnings.daily).toBe(n);
      expect(event.data.borrowerPortfolio.totalLoans).toBe(n);
    }

    for (const agent of agents) {
      const agentCalls = mockQuery.mock.calls.filter(([, params]) => params?.[0] === agent);
      expect(agentCalls).toHaveLength(3);
    }
  });

  it('skips the summary queries on a cache hit', async () => {
    const agents = ['GCACHED'];
    const cached = {
      agentPublicKey: 'GCACHED',
      floatUtilization: { totalFloat: 7, allocated: 7, utilizationPct: 100 },
      earnings: { daily: 1, weekly: 1, monthly: 1, total: 3 },
      borrowerPortfolio: { totalLoans: 0, activeLoans: 0, defaultedLoans: 0 },
      timestamp: '2020-01-01T00:00:00.000Z',
    };
    mockCacheGet.mockResolvedValue(cached);
    mockQuery.mockImplementation(async (text, params) => agentQueryResult(agents, text, params));

    await publishAgentDashboardUpdates();

    expect(mockCacheGet).toHaveBeenCalledWith('agent:dashboard:GCACHED');
    // Only the agent listing ran.
    expect(mockQuery).toHaveBeenCalledTimes(1);
    const [event] = publishedEvents();
    expect(event!.data.floatUtilization.totalFloat).toBe(7);
  });

  it('logs a failed agent listing without throwing', async () => {
    mockQuery.mockRejectedValue(new Error('db down'));

    await expect(publishAgentDashboardUpdates()).resolves.toBeUndefined();

    expect(mockContextLogger.error).toHaveBeenCalledWith(
      'Failed to publish agent dashboard updates',
      expect.objectContaining({ error: expect.any(Error) }),
    );
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it("logs one agent's failed summary without throwing and still publishes the rest", async () => {
    const agents = ['GOK', 'GBROKEN'];
    mockQuery.mockImplementation(async (text, params) => {
      if (params?.[0] === 'GBROKEN') throw new Error('query failed');
      return agentQueryResult(agents, text, params);
    });

    await expect(publishAgentDashboardUpdates()).resolves.toBeUndefined();

    expect(mockContextLogger.error).toHaveBeenCalledWith(
      'Failed to fetch agent dashboard summary',
      expect.objectContaining({ agentPublicKey: 'GBROKEN' }),
    );
    expect(publishedEvents().map((e) => e.agentPublicKey)).toEqual(['GOK']);
  });

  it('caps how many agent summaries are fetched at once', async () => {
    const agents = Array.from({ length: 9 }, (_, i) => `GMANY_${i}`);
    let inFlight = 0;
    let maxInFlight = 0;
    mockQuery.mockImplementation(async (text, params) => {
      if (text.includes('FROM user_profiles')) return agentQueryResult(agents, text, params);
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setImmediate(resolve));
      inFlight--;
      return agentQueryResult(agents, text, params);
    });

    await publishAgentDashboardUpdates();

    expect(mockPublish).toHaveBeenCalledTimes(agents.length);
    // Two agents at a time, three queries each.
    expect(maxInFlight).toBe(6);
  });
});
