"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { FinancialPerformanceDashboard } from "../../../components/dashboards/FinancialPerformanceDashboard";
import { ErrorBoundary } from "../../../components/global_ui/ErrorBoundary";
import { useWalletStore, selectWalletAddress } from "../../../stores/useWalletStore";

type ViewType = "borrower" | "lender";

const VIEW_LABELS: Record<ViewType, string> = { borrower: "Borrower", lender: "Lender" };

export default function AnalyticsPage() {
  const [view, setView] = useState<ViewType>("borrower");
  const address = useWalletStore(selectWalletAddress);
  const queryClient = useQueryClient();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium text-fg">Analytics</h1>
          <p className="mt-1 text-sm text-fg-muted">
            Your loans and score as a borrower, your deposits and yield as a lender.
          </p>
        </div>
        {address && (
          <button
            type="button"
            onClick={() => queryClient.invalidateQueries()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        )}
      </header>

      {!address ? (
        <section className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-fg">Connect your wallet to see your analytics.</p>
        </section>
      ) : (
        <>
          <div className="flex gap-1 border-b border-line" role="group" aria-label="Analytics view">
            {(["borrower", "lender"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`-mb-px border-b-2 px-3 pb-3 pt-1 text-sm font-medium transition-colors ${
                  view === v
                    ? "border-fg text-fg"
                    : "border-transparent text-fg-muted hover:text-fg"
                }`}
              >
                {VIEW_LABELS[v]}
              </button>
            ))}
          </div>

          <ErrorBoundary scope="analytics dashboard" variant="section">
            <FinancialPerformanceDashboard userType={view} walletAddress={address} />
          </ErrorBoundary>
        </>
      )}
    </div>
  );
}
