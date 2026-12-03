"use client";

import dynamic from "next/dynamic";
import { Suspense, useMemo } from "react";
import { useLocale } from "next-intl";
import { formatCurrency } from "../../utils/formatLocale";
import type { RiskTierDataPoint } from "../charts/RiskTierChart";
import {
  useBorrowerLoans,
  useCreditScoreHistory,
  useDepositorPortfolio,
  useLoans,
  usePoolStats,
  useYieldHistory,
} from "@/app/hooks/useApi";
import { SkeletonChart } from "../ui/Skeleton";

const CreditScoreTrendChart = dynamic(
  () => import("../charts/CreditScoreTrendChart").then((m) => m.CreditScoreTrendChart),
  { ssr: false, loading: () => <SkeletonChart /> },
);

const YieldEarningsChart = dynamic(
  () => import("../charts/YieldEarningsChart").then((m) => m.YieldEarningsChart),
  { ssr: false, loading: () => <SkeletonChart /> },
);

const RiskTierChart = dynamic(
  () => import("../charts/RiskTierChart").then((m) => m.RiskTierChart),
  { ssr: false, loading: () => <SkeletonChart /> },
);

interface FinancialPerformanceDashboardProps {
  userType: "borrower" | "lender";
  walletAddress: string;
}

const panel = "rounded-2xl border border-line bg-surface";

function Figures({ items }: { items: Array<{ label: string; value: string; sub?: string }> }) {
  return (
    <dl className={`${panel} grid grid-cols-2 gap-6 p-6 sm:grid-cols-4`}>
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs text-fg-muted">{item.label}</dt>
          <dd className="mt-1 text-xl font-medium tabular-nums text-fg">{item.value}</dd>
          {item.sub && <dd className="mt-0.5 text-xs text-fg-muted">{item.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function PanelMessage({
  title,
  body,
  onRetry,
}: {
  title: string;
  body?: string;
  onRetry?: () => void;
}) {
  return (
    <section className={`${panel} p-6`}>
      <p className="text-sm text-fg">{title}</p>
      {body && <p className="mt-1 text-sm text-fg-muted">{body}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex h-8 items-center rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle"
        >
          Retry
        </button>
      )}
    </section>
  );
}

// ─── Borrower view ─────────────────────────────────────────────────────────────

function BorrowerView({ walletAddress }: { walletAddress: string }) {
  const score = useCreditScoreHistory(walletAddress);
  const borrower = useBorrowerLoans(walletAddress);

  const stats = useMemo(() => {
    const loans = borrower.loans;
    const repaid = loans.filter((l) => l.status === "repaid").length;
    const defaulted = loans.filter((l) => l.status === "defaulted").length;
    const liquidated = loans.filter((l) => l.status === "liquidated").length;
    const resolved = repaid + defaulted + liquidated;
    return {
      total: loans.length,
      active: loans.filter((l) => l.status === "active").length,
      repaid,
      resolved,
      onTimeRate: resolved > 0 ? Math.round((repaid / resolved) * 100) : null,
    };
  }, [borrower.loans]);

  return (
    <div className="space-y-6">
      {borrower.isError ? (
        <PanelMessage title="Could not load your loans." onRetry={() => borrower.refetch()} />
      ) : (
        <Figures
          items={[
            { label: "Loans", value: borrower.isLoading ? "…" : String(stats.total) },
            { label: "Active", value: borrower.isLoading ? "…" : String(stats.active) },
            { label: "Repaid", value: borrower.isLoading ? "…" : String(stats.repaid) },
            {
              label: "Repaid of resolved",
              value: stats.onTimeRate === null ? "—" : `${stats.onTimeRate}%`,
              sub: stats.resolved > 0 ? `${stats.repaid} of ${stats.resolved}` : undefined,
            },
          ]}
        />
      )}

      {score.isLoading ? (
        <SkeletonChart />
      ) : score.isError ? (
        <PanelMessage title="Could not load your score history." onRetry={() => score.refetch()} />
      ) : !score.data || score.data.length === 0 ? (
        <PanelMessage
          title="No score changes yet."
          body="Your score history starts with your first remittance or repayment."
        />
      ) : (
        <Suspense fallback={<SkeletonChart />}>
          <CreditScoreTrendChart data={score.data} />
        </Suspense>
      )}
    </div>
  );
}

// ─── Lender view ───────────────────────────────────────────────────────────────

const RISK_TIERS: Array<Omit<RiskTierDataPoint, "count"> & { min: number; max: number }> = [
  { tier: "Low", color: "var(--color-ok)", min: 0, max: 5 },
  { tier: "Medium", color: "var(--color-warning)", min: 5, max: 10 },
  { tier: "High", color: "var(--color-danger)", min: 10, max: Number.POSITIVE_INFINITY },
];

function LenderView({ walletAddress }: { walletAddress: string }) {
  const locale = useLocale();
  const fmt = (n: number) => formatCurrency(n, locale);
  const portfolio = useDepositorPortfolio(walletAddress);
  const pool = usePoolStats();
  const yieldHistory = useYieldHistory(walletAddress);
  // Pool-wide loans list; optional, as on the lend page.
  const loans = useLoans();

  const deposited = portfolio.data?.depositAmount ?? 0;
  const earned = portfolio.data?.estimatedYield ?? 0;
  const apy = portfolio.data?.apy ?? pool.data?.apy;

  const riskTiers = useMemo((): RiskTierDataPoint[] => {
    const active = (loans.data ?? []).filter((l) => l.status === "active");
    return RISK_TIERS.map(({ tier, color, min, max }) => ({
      tier,
      color,
      count: active.filter((l) => l.interestRate >= min && l.interestRate < max).length,
    }));
  }, [loans.data]);
  const hasRiskData = riskTiers.some((t) => t.count > 0);

  return (
    <div className="space-y-6">
      {portfolio.isError ? (
        <PanelMessage title="Could not load your deposits." onRetry={() => portfolio.refetch()} />
      ) : (
        <Figures
          items={[
            { label: "Deposited", value: portfolio.isLoading ? "…" : fmt(deposited) },
            {
              label: "Current value",
              value: portfolio.isLoading ? "…" : fmt(deposited + earned),
            },
            { label: "Yield earned", value: portfolio.isLoading ? "…" : fmt(earned) },
            {
              label: "APY",
              value: apy === undefined ? "—" : `${apy.toFixed(2)}%`,
              sub:
                pool.data?.utilizationRate === undefined
                  ? undefined
                  : `Pool ${pool.data.utilizationRate.toFixed(1)}% lent out`,
            },
          ]}
        />
      )}

      {yieldHistory.isLoading ? (
        <SkeletonChart />
      ) : yieldHistory.isError ? (
        <PanelMessage
          title="Could not load your yield history."
          onRetry={() => yieldHistory.refetch()}
        />
      ) : !yieldHistory.data || yieldHistory.data.length === 0 ? (
        <PanelMessage
          title="No yield history yet."
          body="It starts once your first deposit earns interest."
        />
      ) : (
        <Suspense fallback={<SkeletonChart />}>
          <YieldEarningsChart data={yieldHistory.data} />
        </Suspense>
      )}

      {hasRiskData ? (
        <Suspense fallback={<SkeletonChart />}>
          <RiskTierChart data={riskTiers} />
        </Suspense>
      ) : (
        <PanelMessage
          title="No active loans to group by risk."
          body={loans.isError ? "The pool's loan list is not available right now." : undefined}
        />
      )}
    </div>
  );
}

// ─── Dashboard ─────────────────────────────────────────────────────────────────

export function FinancialPerformanceDashboard({
  userType,
  walletAddress,
}: FinancialPerformanceDashboardProps) {
  return userType === "borrower" ? (
    <BorrowerView walletAddress={walletAddress} />
  ) : (
    <LenderView walletAddress={walletAddress} />
  );
}
