import { pubsubService } from './pubsubService.js';
import { cacheService } from './cacheService.js';
import { query } from '../db/connection.js';
import logger from '../utils/logger.js';
import { stroopsToAmount } from '../money/decimal.js';
import { env } from '../config/env.js';

const AGENT_DASHBOARD_PUBLISH_INTERVAL_MS = 10_000;

// Agents whose summaries are fetched at once. Each uncached summary runs three
// queries together, so a batch holds at most 6 pool connections and leaves the
// rest of the default pool (DB_POOL_MAX=10) to request traffic.
const AGENT_DASHBOARD_BATCH_SIZE = 2;

interface AgentDashboardSummary {
  agentPublicKey: string;
  floatUtilization: {
    totalFloat: number;
    allocated: number;
    utilizationPct: number;
  };
  earnings: {
    daily: number;
    weekly: number;
    monthly: number;
    total: number;
  };
  borrowerPortfolio: {
    totalLoans: number;
    activeLoans: number;
    defaultedLoans: number;
  };
  timestamp: string;
}

async function fetchAgentDashboardSummary(
  agentPublicKey: string,
): Promise<AgentDashboardSummary | null> {
  try {
    const cacheKey = `agent:dashboard:${agentPublicKey}`;
    const cached = await cacheService.get<AgentDashboardSummary>(cacheKey);
    if (cached) {
      return { ...cached, timestamp: new Date().toISOString() };
    }

    const [floatResult, earningsResult, portfolioResult] = await Promise.all([
      query(
        `SELECT
           COALESCE(SUM(CASE WHEN event_type = 'Deposit' THEN amount ELSE 0 END), 0) as total_float,
           COALESCE(SUM(CASE WHEN event_type = 'Withdraw' THEN amount ELSE 0 END), 0) as total_withdrawn
         FROM contract_events
         WHERE address = $1 AND event_type IN ('Deposit', 'Withdraw')`,
        [agentPublicKey],
      ),
      query(
        `SELECT
           COALESCE(SUM(CASE
             WHEN event_type = 'LoanRepaid' AND created_at >= NOW() - INTERVAL '1 day' THEN amount * 0.005 ELSE 0
           END), 0) as daily,
           COALESCE(SUM(CASE
             WHEN event_type = 'LoanRepaid' AND created_at >= NOW() - INTERVAL '7 days' THEN amount * 0.005 ELSE 0
           END), 0) as weekly,
           COALESCE(SUM(CASE
             WHEN event_type = 'LoanRepaid' AND created_at >= NOW() - INTERVAL '30 days' THEN amount * 0.005 ELSE 0
           END), 0) as monthly
         FROM contract_events
         WHERE address = $1 AND event_type = 'LoanRepaid'`,
        [agentPublicKey],
      ),
      query(
        `SELECT
           COUNT(*) as total_loans,
           COUNT(CASE WHEN status = 'active' THEN 1 END) as active_loans,
           COUNT(CASE WHEN status = 'defaulted' THEN 1 END) as defaulted_loans
         FROM loans
         WHERE borrower_public_key = $1`,
        [agentPublicKey],
      ).catch(() => ({ rows: [{ total_loans: 0, active_loans: 0, defaulted_loans: 0 }] })),
    ]);

    const floatRow = floatResult.rows[0] as Record<string, unknown>;
    const earningsRow = earningsResult.rows[0] as Record<string, unknown>;
    const portfolioRow = portfolioResult.rows[0] as Record<string, unknown>;

    // contract_events amounts are stroops; dashboards show whole tokens.
    const totalFloat = stroopsToAmount(floatRow.total_float as string | null);
    const allocated = Math.max(
      0,
      totalFloat - stroopsToAmount(floatRow.total_withdrawn as string | null),
    );
    const daily = stroopsToAmount(earningsRow.daily as string | null);
    const weekly = stroopsToAmount(earningsRow.weekly as string | null);
    const monthly = stroopsToAmount(earningsRow.monthly as string | null);

    return {
      agentPublicKey,
      floatUtilization: {
        totalFloat,
        allocated,
        utilizationPct: totalFloat > 0 ? (allocated / totalFloat) * 100 : 0,
      },
      earnings: {
        daily,
        weekly,
        monthly,
        total: daily + weekly + monthly,
      },
      borrowerPortfolio: {
        totalLoans: Number(portfolioRow.total_loans ?? 0),
        activeLoans: Number(portfolioRow.active_loans ?? 0),
        defaultedLoans: Number(portfolioRow.defaulted_loans ?? 0),
      },
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    logger.withContext().error('Failed to fetch agent dashboard summary', {
      agentPublicKey,
      error,
    });
    return null;
  }
}

async function publishAgentDashboardUpdate(agentPublicKey: string): Promise<boolean> {
  const summary = await fetchAgentDashboardSummary(agentPublicKey);
  if (!summary) return false;
  await pubsubService.publish({
    type: 'agent_dashboard_update',
    agentPublicKey,
    data: summary,
  });
  return true;
}

export async function publishAgentDashboardUpdates(): Promise<void> {
  try {
    const agentResult = await query(
      `SELECT DISTINCT public_key FROM user_profiles
       WHERE metadata->>'role' IN ('admin', 'agent', 'lender')
         AND metadata->>'is_suspended' IS DISTINCT FROM 'true'`,
    );

    const agentPublicKeys = agentResult.rows.map(
      (row) => (row as { public_key: string }).public_key,
    );

    let published = 0;
    for (let start = 0; start < agentPublicKeys.length; start += AGENT_DASHBOARD_BATCH_SIZE) {
      const batch = agentPublicKeys.slice(start, start + AGENT_DASHBOARD_BATCH_SIZE);
      const results = await Promise.all(batch.map(publishAgentDashboardUpdate));
      published += results.filter(Boolean).length;
    }

    logger.withContext().info('Published agent dashboard updates', {
      agentCount: agentPublicKeys.length,
      published,
    });
  } catch (error) {
    logger.withContext().error('Failed to publish agent dashboard updates', { error });
  }
}

let interval: ReturnType<typeof setInterval> | undefined;

export function startAgentDashboardPublisher(): void {
  if (interval) return;
  if (env.NODE_ENV === 'test') return;

  void publishAgentDashboardUpdates();
  interval = setInterval(
    () => void publishAgentDashboardUpdates(),
    AGENT_DASHBOARD_PUBLISH_INTERVAL_MS,
  );
  interval.unref?.();

  logger.withContext().info('Agent dashboard publisher started', {
    intervalMs: AGENT_DASHBOARD_PUBLISH_INTERVAL_MS,
  });
}

export function stopAgentDashboardPublisher(): void {
  if (interval) {
    clearInterval(interval);
    interval = undefined;
    logger.withContext().info('Agent dashboard publisher stopped');
  }
}
