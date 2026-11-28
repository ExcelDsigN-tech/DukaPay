"use client";

import dynamic from "next/dynamic";
import { Suspense, useState, useMemo } from "react";
import { useLocale } from "next-intl";
import { formatCurrency } from "../../utils/formatLocale";
import type { CreditScoreDataPoint } from "../charts/CreditScoreTrendChart";
import type { YieldDataPoint } from "../charts/YieldEarningsChart";
import type { RiskTierDataPoint } from "../charts/RiskTierChart";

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

import {
  useCreditScoreHistory,
  useYieldHistory,
  useLoans,
  usePoolStats,
  useDepositorPortfolio,
} from "@/app/hooks/useApi";
import { Card, CardHeader, CardTitle, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { AnalyticsSkeleton } from "../skeletons/AnalyticsSkeleton";
import { SkeletonChart } from "../ui/Skeleton";
import { RefreshCw } from "lucide-react";

interface FinancialPerformanceDashboardProps {
  userId: string;
  userType?: "borrower" | "lender" | "both";
  walletAddress?: string;
}

// ─── Mock data generators ──────────────────────────────────────────────────────

// Fixed values, not Math.random: the page is server-rendered, so demo data must
// be identical on server and client or hydration fails.
const MOCK_CREDIT_SCORE_DATA: CreditScoreDataPoint[] = [
  { date: "Jan", score: 655, event: "New loan approved" },
  { date: "Feb", score: 662, event: "On-time payment" },
  { date: "Mar", score: 670, event: "" },
  { date: "Apr", score: 668, event: "" },
  { date: "May", score: 681, event: "On-time payment" },
  { date: "Jun", score: 690, event: "Payment received" },
  { date: "Jul", score: 702, event: "Loan repaid" },
  { date: "Aug", score: 698, event: "" },
  { date: "Sep", score: 710, event: "New loan approved" },
  { date: "Oct", score: 718, event: "On-time payment" },
  { date: "Nov", score: 726, event: "" },
  { date: "Dec", score: 735, event: "Payment received" },
];

const MOCK_YIELD_DATA: YieldDataPoint[] = [
  { date: "Jan", earnings: 182.4, apy: 9.6, principal: 5000 },
  { date: "Feb", earnings: 205.1, apy: 10.2, principal: 5500 },
  { date: "Mar", earnings: 168.9, apy: 8.8, principal: 6000 },
  { date: "Apr", earnings: 241.3, apy: 11.4, principal: 6500 },
  { date: "May", earnings: 226.7, apy: 10.9, principal: 7000 },
  { date: "Jun", earnings: 259.5, apy: 12.1, principal: 7500 },
  { date: "Jul", earnings: 233.8, apy: 10.5, principal: 8000 },
  { date: "Aug", earnings: 278.2, apy: 12.6, principal: 8500 },
  { date: "Sep", earnings: 264.0, apy: 11.8, principal: 9000 },
  { date: "Oct", earnings: 301.6, apy: 13.2, principal: 9500 },
  { date: "Nov", earnings: 287.9, apy: 12.4, principal: 10000 },
  { date: "Dec", earnings: 318.3, apy: 13.5, principal: 10500 },
];

const generateMockLoanStats = () => ({
  total: 8,
  approved: 7,
  repaid: 5,
  active: 2,
  defaulted: 1,
  onTimeRate: 80,
});

const generateMockDepositorStats = () => ({
  depositAmount: 12500,
  currentValue: 13250,
  yieldEarned: 750,
  apy: 8.5,
  utilizationRate: 72,
});

const generateMockRiskTierData = (): RiskTierDataPoint[] => [
  { tier: "Low", count: 8, color: "#10b981" },
  { tier: "Medium", count: 5, color: "#f59e0b" },
  { tier: "High", count: 2, color: "#ef4444" },
];

// ─── Score improvement actions ─────────────────────────────────────────────────

function getScoreImprovementActions(score: number): string[] {
  if (score >= 750) {
    return [
      "Maintain your on-time payment streak to keep an excellent score.",
      "Consider applying for larger loan amounts to leverage your high score.",
      "Your score qualifies for the lowest available interest rates.",
    ];
  }
  if (score >= 670) {
    return [
      "Pay all upcoming instalments on time to boost your score by 20–40 pts.",
      "Reduce outstanding loan balance below 30% of your credit limit.",
      "Avoid requesting new loans for at least 60 days.",
    ];
  }
  return [
    "Repay any overdue amounts immediately to stop score decline.",
    "Keep loan utilisation below 30% of your approved limit.",
    "Build a consistent 6-month on-time payment history.",
  ];
}

// ─── Stat card helper ──────────────────────────────────────────────────────────

function StatCard({ title, value, sub }: { title: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-xs font-medium text-fg-muted">{title}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums text-fg">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-fg-muted">{sub}</p>}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export function FinancialPerformanceDashboard({
  userId,
  userType = "both",
  walletAddress,
}: FinancialPerformanceDashboardProps) {
  const locale = useLocale();
  const [useMockData, setUseMockData] = useState(true);

  // ── Existing chart data hooks ──
  const {
    data: creditScoreData,
    isLoading: isLoadingScore,
    error: scoreError,
    refetch: refetchScore,
  } = useCreditScoreHistory(userId, {
    enabled: !useMockData && (userType === "borrower" || userType === "both"),
  });

  const {
    data: yieldData,
    isLoading: isLoadingYield,
    error: yieldError,
    refetch: refetchYield,
  } = useYieldHistory(userId, {
    enabled: !useMockData && (userType === "lender" || userType === "both"),
  });

  // ── New: borrower data ──
  const { data: loans = [] } = useLoans({
    enabled: !useMockData && (userType === "borrower" || userType === "both"),
  });

  // ── New: lender data ──
  const { data: poolStats } = usePoolStats({
    enabled: !useMockData && (userType === "lender" || userType === "both"),
  });
  const { data: depositorPortfolio } = useDepositorPortfolio(walletAddress, {
    enabled: !useMockData && !!walletAddress && (userType === "lender" || userType === "both"),
  });

  // ── Derived display data ──
  const displayCreditScoreData = useMockData ? MOCK_CREDIT_SCORE_DATA : (creditScoreData ?? []);
  const displayYieldData = useMockData ? MOCK_YIELD_DATA : (yieldData ?? []);

  const displayLoanStats = useMemo(() => {
    if (useMockData) return generateMockLoanStats();
    const total = loans.length;
    const repaid = loans.filter((l) => l.status === "repaid").length;
    const active = loans.filter((l) => l.status === "active").length;
    const defaulted = loans.filter((l) => l.status === "defaulted").length;
    const liquidated = loans.filter((l) => l.status === "liquidated").length;
    const approved = loans.filter((l) => l.status !== "pending").length;
    const resolved = repaid + defaulted + liquidated;
    const onTimeRate = resolved > 0 ? Math.round((repaid / resolved) * 100) : 0;
    return { total, approved, repaid, active, defaulted, onTimeRate };
  }, [useMockData, loans]);

  const displayDepositorStats = useMemo(() => {
    if (useMockData) return generateMockDepositorStats();
    return {
      depositAmount: depositorPortfolio?.depositAmount ?? 0,
      currentValue: depositorPortfolio
        ? depositorPortfolio.depositAmount + depositorPortfolio.estimatedYield
        : 0,
      yieldEarned: depositorPortfolio?.estimatedYield ?? 0,
      apy: depositorPortfolio?.apy ?? poolStats?.apy ?? 0,
      utilizationRate: poolStats?.utilizationRate ?? 0,
    };
  }, [useMockData, depositorPortfolio, poolStats]);

  const displayRiskTierData = useMemo((): RiskTierDataPoint[] => {
    if (useMockData) return generateMockRiskTierData();
    const activeLoans = loans.filter((l) => l.status === "active");
    return [
      {
        tier: "Low",
        count: activeLoans.filter((l) => l.interestRate < 5).length,
        color: "#10b981",
      },
      {
        tier: "Medium",
        count: activeLoans.filter((l) => l.interestRate >= 5 && l.interestRate < 10).length,
        color: "#f59e0b",
      },
      {
        tier: "High",
        count: activeLoans.filter((l) => l.interestRate >= 10).length,
        color: "#ef4444",
      },
    ];
  }, [useMockData, loans]);

  const currentScore = displayCreditScoreData[displayCreditScoreData.length - 1]?.score ?? 0;
  const improvementActions = getScoreImprovementActions(currentScore);

  const showCreditScore = userType === "borrower" || userType === "both";
  const showYield = userType === "lender" || userType === "both";

  const handleRefresh = () => {
    if (!useMockData) {
      refetchScore();
      refetchYield();
    } else {
      setUseMockData(false);
      setTimeout(() => setUseMockData(true), 100);
    }
  };

  const fmt = (n: number) => formatCurrency(n, locale);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-zinc-100">
            Financial Performance
          </h2>
          <p className="text-sm text-gray-600 dark:text-zinc-400 mt-1">
            Track your{" "}
            {userType === "both"
              ? "credit score and yield"
              : userType === "borrower"
                ? "credit score"
                : "yield"}{" "}
            performance over time
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          className="flex items-center gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Demo mode indicator */}
      {useMockData && (
        <Card className="bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900 p-4">
          <p className="text-sm text-blue-900 dark:text-blue-300">
            <strong>Demo mode:</strong> Displaying sample data for visualization. Connect to backend
            API to see real historical data.
          </p>
        </Card>
      )}

      {/* ── Borrower section ── */}
      {showCreditScore && (
        <div className="space-y-6">
          {/* Loan history stats */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCard title="Total Loans" value={displayLoanStats.total} />
            <StatCard title="Active" value={displayLoanStats.active} />
            <StatCard title="Repaid" value={displayLoanStats.repaid} />
            <StatCard
              title="On-time Rate"
              value={`${displayLoanStats.onTimeRate}%`}
              sub={`${displayLoanStats.repaid} of ${
                displayLoanStats.repaid + displayLoanStats.defaulted
              } resolved`}
            />
          </div>

          {/* Credit score chart */}
          {isLoadingScore && !useMockData ? (
            <AnalyticsSkeleton />
          ) : scoreError && !useMockData ? (
            <Card className="p-8">
              <div className="text-center">
                <p className="text-red-600 mb-4">Error loading credit score data</p>
                <Button onClick={() => refetchScore()}>Retry</Button>
              </div>
            </Card>
          ) : (
            <Suspense fallback={<SkeletonChart />}>
              <CreditScoreTrendChart data={displayCreditScoreData} />
            </Suspense>
          )}

          {/* Score improvement actions */}
          <Card>
            <CardHeader>
              <CardTitle>Next Steps to Improve Your Score</CardTitle>
              <p className="text-sm text-gray-600 dark:text-zinc-400 mt-1">
                Based on your current score of <strong>{currentScore}</strong>
              </p>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {improvementActions.map((action, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <span className="h-5 w-5 rounded-full bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {i + 1}
                      </span>
                    </span>
                    <span className="text-zinc-700 dark:text-zinc-300">{action}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Lender section ── */}
      {showYield && (
        <div className="space-y-6">
          {/* Depositor stats */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard title="Total Deposited" value={fmt(displayDepositorStats.depositAmount)} />
            <StatCard
              title="Current Value"
              value={fmt(displayDepositorStats.currentValue)}
              sub={
                displayDepositorStats.depositAmount > 0
                  ? `+${(
                      ((displayDepositorStats.currentValue - displayDepositorStats.depositAmount) /
                        displayDepositorStats.depositAmount) *
                      100
                    ).toFixed(2)}% growth`
                  : undefined
              }
            />
            <StatCard
              title="Yield Earned"
              value={fmt(displayDepositorStats.yieldEarned)}
              sub={`${displayDepositorStats.apy.toFixed(2)}% APY`}
            />
          </div>

          {/* Pool utilisation */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <StatCard
              title="Pool Utilisation"
              value={`${displayDepositorStats.utilizationRate.toFixed(1)}%`}
              sub="Percentage of pool currently lent out"
            />
            <StatCard
              title="Current APY"
              value={`${displayDepositorStats.apy.toFixed(2)}%`}
              sub="Annual percentage yield on your deposits"
            />
          </div>

          {/* Yield chart */}
          {isLoadingYield && !useMockData ? (
            <AnalyticsSkeleton />
          ) : yieldError && !useMockData ? (
            <Card className="p-8">
              <div className="text-center">
                <p className="text-red-600 mb-4">Error loading yield data</p>
                <Button onClick={() => refetchYield()}>Retry</Button>
              </div>
            </Card>
          ) : (
            <Suspense fallback={<SkeletonChart />}>
              <YieldEarningsChart data={displayYieldData} />
            </Suspense>
          )}

          {/* Active loan risk tier breakdown */}
          <Suspense fallback={<SkeletonChart />}>
            <RiskTierChart data={displayRiskTierData} />
          </Suspense>
        </div>
      )}

      {/* ── Insights section (unchanged) ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {showCreditScore && (
          <Card className="p-6">
            <h3 className="mb-2 text-sm font-medium text-fg">Credit Score Insight</h3>
            <p className="text-xs text-fg-muted">
              {displayCreditScoreData.length > 0 &&
              displayCreditScoreData[displayCreditScoreData.length - 1].score >= 750
                ? "Your score qualifies you for the best loan rates."
                : "Keep making on-time payments to improve your score."}
            </p>
          </Card>
        )}

        {showYield && (
          <Card className="p-6">
            <h3 className="mb-2 text-sm font-medium text-fg">Yield Performance</h3>
            <p className="text-xs text-fg-muted">
              Your portfolio is generating consistent returns. Consider diversifying for optimal
              yield.
            </p>
          </Card>
        )}

        <Card className="p-6">
          <h3 className="mb-2 text-sm font-medium text-fg">Next Steps</h3>
          <p className="text-xs text-fg-muted">
            {userType === "borrower"
              ? "Apply for a new loan to leverage your improved credit score."
              : "Increase your lending pool to maximize earnings potential."}
          </p>
        </Card>
      </div>
    </div>
  );
}
