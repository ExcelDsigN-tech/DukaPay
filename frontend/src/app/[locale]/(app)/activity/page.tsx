"use client";

import { useState, useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Clock, ExternalLink } from "lucide-react";
import {
  useWalletStore,
  selectIsWalletConnected,
  selectWalletAddress,
} from "../../../stores/useWalletStore";
import { useBorrowerLoans, useRemittances } from "../../../hooks/useApi";
import { ErrorBoundary } from "../../../components/global_ui/ErrorBoundary";
import { StatusIndicator } from "../../../components/ui/StatusIndicator";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PaginationControls } from "../../../components/ui/PaginationControls";
import { downloadCsv, rowsToCsv } from "../../../utils/csv";
import { formatCurrency, formatDate } from "../../../utils/formatLocale";

type FilterType = "all" | "loan" | "remittance";

interface ActivityItem {
  id: string;
  type:
    | "Loan request"
    | "Loan active"
    | "Loan repaid"
    | "Loan defaulted"
    | "Loan liquidated"
    | "Loan extended"
    | "Loan refinanced"
    | "Remittance";
  description: string;
  amount: string;
  timestamp: string;
  status:
    | "pending"
    | "active"
    | "completed"
    | "repaid"
    | "failed"
    | "defaulted"
    | "liquidated"
    | "processing";
  txHash?: string;
}

const ITEMS_PER_PAGE = 20;

export default function ActivityPage() {
  const t = useTranslations("ActivityPage");
  const locale = useLocale();
  const isConnected = useWalletStore(selectIsWalletConnected);
  const [currentPage, setCurrentPage] = useState(1);
  const [filterType, setFilterType] = useState<FilterType>("all");

  const address = useWalletStore(selectWalletAddress);
  const { loans, isLoading: loansLoading } = useBorrowerLoans(
    isConnected ? (address ?? undefined) : undefined,
  );
  const { data: remittances = [], isLoading: remittancesLoading } = useRemittances({
    enabled: isConnected,
  });

  const isLoading = loansLoading || remittancesLoading;
  const isFilteredView = filterType !== "all";

  const allActivity = useMemo(() => {
    const loanEvents: ActivityItem[] = loans.map((loan) => ({
      // latestEventType is optional and may be surfaced by indexer-backed APIs.
      // When present, prioritize it so refinance/extension activity appears.
      id: `loan-${loan.id}`,
      type:
        loan.latestEventType === "LoanExtended"
          ? "Loan extended"
          : loan.latestEventType === "LoanRefinanced"
            ? "Loan refinanced"
            : loan.status === "repaid"
              ? "Loan repaid"
              : loan.status === "liquidated"
                ? "Loan liquidated"
                : loan.status === "defaulted"
                  ? "Loan defaulted"
                  : loan.status === "active"
                    ? "Loan active"
                    : "Loan request",
      description: `Loan #${loan.id}`,
      // One row per loan, not a cash flow, so the principal carries no sign.
      amount: formatCurrency(loan.principal, locale),
      timestamp: loan.approvedAt ?? "",
      status: loan.status === "pending_indexing" ? "pending" : loan.status,
      txHash: undefined,
    }));

    const remittanceEvents: ActivityItem[] = remittances.map((remittance) => ({
      id: `remittance-${remittance.id}`,
      type: "Remittance",
      description: `To ${remittance.recipientAddress.slice(
        0,
        6,
      )}...${remittance.recipientAddress.slice(-4)}`,
      amount: `-${formatCurrency(remittance.amount, locale)}`,
      timestamp: new Date(remittance.createdAt).toISOString(),
      status: remittance.status,
      txHash: undefined,
    }));

    let combined = [...loanEvents, ...remittanceEvents];

    // Apply filters
    if (filterType === "loan") {
      combined = combined.filter((item) => item.type.includes("Loan"));
    } else if (filterType === "remittance") {
      combined = combined.filter((item) => item.type === "Remittance");
    }

    // Sort by timestamp descending; undated items (still indexing) are newest.
    const time = (ts: string) => new Date(ts).getTime() || Number.MAX_SAFE_INTEGER;
    return combined.sort((a, b) => time(b.timestamp) - time(a.timestamp));
  }, [loans, remittances, filterType, locale]);

  const totalPages = Math.ceil(allActivity.length / ITEMS_PER_PAGE);
  const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedActivity = allActivity.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  function handleExportCsv() {
    const today = new Date().toISOString().split("T")[0];
    const rows = allActivity.map((item) => ({
      date: formatDate(item.timestamp, locale),
      type: item.type,
      amount: item.amount,
      status: item.status,
      transactionHash: item.txHash ?? "",
      stellarExplorerLink: item.txHash
        ? `https://stellar.expert/explorer/public/tx/${item.txHash}`
        : "",
    }));
    downloadCsv(`dukapay-activity-${today}.csv`, rowsToCsv(rows));
  }

  if (!isConnected) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-xl font-medium text-fg">{t("notConnected")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("connectWalletToViewActivity")}</p>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
          <p className="mt-1 text-sm text-fg-muted">{t("description")}</p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={allActivity.length === 0 || isLoading}
          className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
        >
          Export CSV
        </button>
      </header>

      <div className="rounded-2xl border border-line bg-surface">
        <ErrorBoundary scope="activity filters" variant="section">
          <div className="flex gap-1 border-b border-line px-4 pt-3">
            {(["all", "loan", "remittance"] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => {
                  setFilterType(filter);
                  setCurrentPage(1);
                }}
                className={`-mb-px border-b-2 px-3 pb-3 pt-1 text-sm font-medium transition-colors ${
                  filterType === filter
                    ? "border-fg text-fg"
                    : "border-transparent text-fg-muted hover:text-fg"
                }`}
                aria-pressed={filterType === filter}
              >
                {t(`filters.${filter}`)}
              </button>
            ))}
          </div>
        </ErrorBoundary>

        <ErrorBoundary scope="activity list" variant="section">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-subtle" />
              ))}
            </div>
          ) : paginatedActivity.length === 0 ? (
            <EmptyState
              icon={Clock}
              title={isFilteredView ? "No matching activity" : t("emptyState.title")}
              description={
                isFilteredView
                  ? "Try another filter to see more loan and remittance history."
                  : t("emptyState.description")
              }
              actionLabel={isFilteredView ? undefined : "Send your first remittance"}
              actionHref={isFilteredView ? undefined : `/${locale}/send-remittance`}
            />
          ) : (
            <ul className="divide-y divide-line">
              {paginatedActivity.map((item) => (
                <li
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-6 py-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-fg">{item.type}</p>
                    <p className="flex items-center gap-1.5 text-xs text-fg-muted">
                      {item.description}
                      {item.txHash && (
                        <a
                          href={`https://stellar.expert/explorer/public/tx/${item.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-link"
                          aria-label={`View transaction ${item.txHash} on Stellar Explorer`}
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm tabular-nums text-fg">{item.amount}</p>
                    <p className="text-xs text-fg-muted">{formatDate(item.timestamp, locale)}</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1 sm:col-start-1">
                    <StatusIndicator
                      label={t(`status.${item.status}`)}
                      tone={getStatusTone(item.status)}
                      title={`Transaction status: ${t(`status.${item.status}`)}`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            hasPrevious={currentPage > 1}
            hasNext={currentPage < totalPages}
            onPageChange={setCurrentPage}
            onPrevious={() => setCurrentPage((p) => Math.max(1, p - 1))}
            onNext={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            summary={t("pagination.showing", {
              start: startIdx + 1,
              end: Math.min(startIdx + ITEMS_PER_PAGE, allActivity.length),
              total: allActivity.length,
            })}
            className="px-6 pb-4"
          />
        </ErrorBoundary>
      </div>
    </div>
  );
}

function getStatusTone(status: string): "success" | "warning" | "danger" | "info" | "neutral" {
  switch (status) {
    case "completed":
    case "repaid":
      return "success";
    case "pending":
    case "processing":
      return "warning";
    case "failed":
    case "defaulted":
    case "liquidated":
      return "danger";
    case "active":
      return "info";
    default:
      return "neutral";
  }
}
