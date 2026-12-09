"use client";

import { useMemo, useState } from "react";
import { SendHorizontal, ArrowUpRight, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useWalletStore,
  selectIsWalletConnected,
  selectWalletAddress,
} from "../../../stores/useWalletStore";
import { useMyCashPickupClaims, useRemittancesPage, type Remittance } from "../../../hooks/useApi";
import { StatusIndicator } from "../../../components/ui/StatusIndicator";
import { ErrorBoundary } from "../../../components/global_ui/ErrorBoundary";
import { Spinner } from "../../../components/global_ui/Spinner";
import { PaginationControls } from "../../../components/ui/PaginationControls";
import Link from "next/link";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatCurrency, formatDate } from "../../../utils/formatLocale";

const STATUS_TONE: Record<Remittance["status"], "success" | "warning" | "info" | "danger"> = {
  completed: "success",
  pending: "warning",
  processing: "info",
  failed: "danger",
};

type StatusFilter = "all" | Remittance["status"];

const PAGE_SIZE = 20;

function ConnectWalletPrompt() {
  const t = useTranslations("RemittanceHistory");
  return (
    <div className="mx-auto max-w-7xl p-8 lg:p-12">
      <section className="rounded-2xl border border-line bg-surface p-8">
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-2 max-w-md text-sm text-fg-muted">{t("connectPrompt")}</p>
      </section>
    </div>
  );
}

export default function RemittancesPage() {
  const locale = useLocale();
  const t = useTranslations("RemittanceHistory");
  const isConnected = useWalletStore(selectIsWalletConnected);
  const address = useWalletStore(selectWalletAddress);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [pageCursors, setPageCursors] = useState<Record<number, string | null>>({ 1: null });
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  const statusParam = statusFilter === "all" ? undefined : statusFilter;
  const {
    data: remittancesPage,
    isLoading,
    isError,
  } = useRemittancesPage(
    {
      limit: PAGE_SIZE,
      cursor: pageCursors[page] ?? null,
      status: statusParam,
    },
    { enabled: isConnected },
  );

  const { data: cashPickupClaims = [] } = useMyCashPickupClaims({ enabled: isConnected });

  const remittances = useMemo(() => remittancesPage?.items ?? [], [remittancesPage?.items]);
  const totalPages = Math.max(
    page,
    remittancesPage?.pageInfo.hasNext
      ? Object.keys(pageCursors).length + 1
      : Object.keys(pageCursors).length,
  );

  const stats = useMemo(() => {
    if (remittances.length === 0) {
      return null;
    }

    const completed = remittances.filter((remittance) => remittance.status === "completed");
    const totalRemitted = completed.reduce((sum, remittance) => sum + remittance.amount, 0);
    const avgAmount = completed.length > 0 ? totalRemitted / completed.length : 0;
    const referenceDate = new Date();
    const nowMs = referenceDate.getTime();
    const lastCompletedDate =
      completed.length > 0 ? new Date(completed[completed.length - 1].createdAt).getTime() : nowMs;
    const months =
      completed.length > 0
        ? Math.max(1, Math.ceil((nowMs - lastCompletedDate) / (1000 * 60 * 60 * 24 * 30)))
        : 1;

    return {
      totalRemitted,
      avgAmount,
      count: completed.length,
      frequency: completed.length / months,
    };
  }, [remittances]);

  if (!isConnected) {
    return <ConnectWalletPrompt />;
  }

  const panel = "rounded-2xl border border-line bg-surface";
  const fieldClass =
    "h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring";

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-6 p-8 lg:p-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
          {address && (
            <p className="mt-1 font-mono text-xs text-fg-muted">
              {address.slice(0, 6)}…{address.slice(-4)}
            </p>
          )}
        </div>
        <Link
          href={`/${locale}/send-remittance`}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover"
        >
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          {t("newRemittance")}
        </Link>
      </header>

      <ErrorBoundary scope="remittance stats" variant="section">
        <section aria-label={t("summaryLabel")} className={`${panel} p-6`}>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            {[
              {
                label: t("totalRemitted"),
                value: stats ? formatCurrency(stats.totalRemitted, locale) : "—",
                sub: t("completedCount", { count: stats?.count ?? 0 }),
              },
              {
                label: t("averageAmount"),
                value: stats ? formatCurrency(stats.avgAmount, locale) : "—",
                sub: t("perTransfer"),
              },
              {
                label: t("frequency"),
                value: stats ? t("perMonth", { value: stats.frequency.toFixed(1) }) : "—",
                sub: t("averagePerMonth"),
              },
            ].map((item) => (
              <div key={item.label}>
                <p className="text-xs text-fg-muted">{item.label}</p>
                <p className="mt-1 text-2xl font-medium tabular-nums text-fg">{item.value}</p>
                <p className="mt-0.5 text-xs text-fg-muted">{item.sub}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 border-t border-line pt-3 text-xs text-fg-muted">{t("pageScope")}</p>
        </section>
      </ErrorBoundary>

      {cashPickupClaims.length > 0 && (
        <section aria-label={t("pickupTitle")} className={panel}>
          <div className="px-6 pt-5 pb-3">
            <h2 className="text-sm font-medium text-fg">{t("pickupTitle")}</h2>
            <p className="mt-1 text-sm text-fg-muted">{t("pickupDescription")}</p>
          </div>
          <div className="divide-y divide-line border-t border-line">
            {cashPickupClaims.map((claim) => (
              <div
                key={claim.id}
                className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
              >
                <div>
                  <p className="text-sm font-medium tabular-nums text-fg">
                    {t("pickupCredited", { amount: formatCurrency(claim.amount, locale) })}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {t("pickupAgent", {
                      agent: `${claim.agentAddress.slice(0, 8)}…${claim.agentAddress.slice(-6)}`,
                      status: claim.status,
                    })}
                  </p>
                </div>
                {claim.status === "credited" && claim.redeemCode && (
                  <div className="rounded-lg border border-line bg-subtle px-3 py-2 text-right">
                    <p className="text-xs text-fg-muted">{t("pickupCode")}</p>
                    <p className="font-mono text-base font-medium tracking-[0.2em] text-fg">
                      {claim.redeemCode}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={`${panel} space-y-4 p-6`} aria-label={t("filtersLabel")}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder={t("search")}
              aria-label={t("searchLabel")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${fieldClass} pl-9`}
            />
          </div>
          <div className="flex flex-wrap gap-1 rounded-lg bg-subtle p-1">
            {(["all", "completed", "pending", "processing", "failed"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === s
                    ? "bg-surface text-fg shadow-sm"
                    : "text-fg-muted hover:text-fg"
                }`}
                aria-pressed={statusFilter === s}
              >
                {t(`status.${s}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["filter-date-from", "dateFrom", "date", dateFrom, setDateFrom],
              ["filter-date-to", "dateTo", "date", dateTo, setDateTo],
              ["filter-min-amount", "minAmount", "number", minAmount, setMinAmount],
              ["filter-max-amount", "maxAmount", "number", maxAmount, setMaxAmount],
            ] as const
          ).map(([id, key, type, value, setValue]) => (
            <div key={id}>
              <label htmlFor={id} className="mb-1 block text-xs font-medium text-fg-muted">
                {t(`filters.${key}`)}
              </label>
              <input
                id={id}
                type={type}
                placeholder={type === "number" ? "0.00" : undefined}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                aria-describedby={`${id}-hint`}
                className={`${fieldClass} tabular-nums`}
              />
              <span id={`${id}-hint`} className="sr-only">
                {t(`filters.${key}Hint`)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <ErrorBoundary scope="remittances table" variant="section">
        <section aria-label={t("listLabel")}>
          {isLoading ? (
            <div className="flex justify-center py-20">
              <Spinner type="spin" size={32} />
            </div>
          ) : isError ? (
            <div className={`${panel} p-8 text-center text-sm text-danger`}>{t("loadError")}</div>
          ) : remittances.length === 0 ? (
            <EmptyState
              icon={SendHorizontal}
              title={statusFilter !== "all" ? t("emptyFilteredTitle") : t("emptyTitle")}
              description={
                statusFilter !== "all" ? t("emptyFilteredDescription") : t("emptyDescription")
              }
              actionLabel={statusFilter !== "all" ? undefined : t("emptyAction")}
              actionHref={statusFilter !== "all" ? undefined : `/${locale}/send-remittance`}
              actionIcon={<ArrowUpRight className="h-4 w-4" />}
            />
          ) : (
            <div className={`${panel} overflow-hidden`}>
              <table className="w-full text-sm">
                <thead className="border-b border-line text-left text-xs text-fg-muted">
                  <tr>
                    <th className="px-6 py-3 font-medium">{t("columns.recipient")}</th>
                    <th className="px-6 py-3 text-right font-medium">{t("columns.amount")}</th>
                    <th className="px-6 py-3 font-medium">{t("columns.currency")}</th>
                    <th className="px-6 py-3 font-medium">{t("columns.delivery")}</th>
                    <th className="px-6 py-3 font-medium">{t("columns.date")}</th>
                    <th className="px-6 py-3 font-medium">{t("columns.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {remittances.map((remittance) => (
                    <tr key={remittance.id}>
                      <td className="px-6 py-4 font-mono text-xs text-fg">
                        {remittance.recipientAddress.slice(0, 8)}…
                        {remittance.recipientAddress.slice(-6)}
                      </td>
                      <td className="px-6 py-4 text-right tabular-nums text-fg">
                        {formatCurrency(remittance.amount, locale)}
                      </td>
                      <td className="px-6 py-4 text-fg-muted">
                        {remittance.fromCurrency} → {remittance.toCurrency}
                      </td>
                      <td className="px-6 py-4 text-fg-muted">
                        {remittance.deliveryMethod === "cash_pickup"
                          ? remittance.recipientRegion
                            ? t("deliveryPickupIn", { region: remittance.recipientRegion })
                            : t("deliveryPickup")
                          : t("deliveryWallet")}
                      </td>
                      <td className="px-6 py-4 text-fg-muted">
                        {formatDate(remittance.createdAt, locale)}
                      </td>
                      <td className="px-6 py-4">
                        <StatusIndicator
                          label={t(`status.${remittance.status}`)}
                          tone={STATUS_TONE[remittance.status]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </ErrorBoundary>

      {!isLoading && !isError && remittances.length > 0 && (
        <PaginationControls
          currentPage={page}
          totalPages={totalPages}
          hasPrevious={page > 1}
          hasNext={Boolean(remittancesPage?.pageInfo.hasNext)}
          onPageChange={(nextPage) => {
            if (pageCursors[nextPage] !== undefined) {
              setPage(nextPage);
              return;
            }

            if (nextPage === page + 1 && remittancesPage?.pageInfo.nextCursor) {
              setPageCursors((current) => ({
                ...current,
                [nextPage]: remittancesPage.pageInfo.nextCursor,
              }));
              setPage(nextPage);
            }
          }}
          onPrevious={() => setPage((previous) => Math.max(1, previous - 1))}
          onNext={() => {
            if (remittancesPage?.pageInfo.nextCursor) {
              setPageCursors((current) => ({
                ...current,
                [page + 1]: remittancesPage.pageInfo.nextCursor,
              }));
              setPage(page + 1);
            }
          }}
          summary={t("summary", { count: remittances.length, page })}
        />
      )}
    </div>
  );
}
