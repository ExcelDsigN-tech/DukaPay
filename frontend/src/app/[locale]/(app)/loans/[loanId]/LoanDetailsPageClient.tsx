"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LoanDetailSkeleton } from "../../../../components/skeletons/LoanDetailSkeleton";
import { useLoan, useLoanAmortizationSchedule, useLoanEvents } from "../../../../hooks/useApi";
import { useLoanStream } from "../../../../hooks/useLoanStream";
import { RepaymentScheduleTable } from "../../../../components/loan-wizard/RepaymentScheduleTable";
import { RefinanceLoanModal } from "../../../../components/loan-wizard/RefinanceLoanModal";
import { ExtensionLoanModal } from "../../../../components/loan-wizard/ExtensionLoanModal";
import { RepaymentProgress } from "../../../../components/ui/RepaymentProgress";
import { LoanTimeline } from "../../../../components/ui/LoanTimeline";
import { TxHashLink } from "../../../../components/ui/TxHashLink";
import { LoanHealth } from "../../../../components/loan/LoanHealth";
import { downloadCsv, rowsToCsv } from "../../../../utils/csv";
import { formatCurrency } from "../../../../utils/formatLocale";

function formatDate(iso: string | undefined, locale: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const REALTIME_DOT: Record<string, string> = {
  connected: "bg-ok",
  polling: "bg-warning",
  disconnected: "bg-danger",
};

const secondaryAction =
  "inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle";

function getDaysRemaining(deadline: string | undefined): number | null {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function LoanDetailsPageClient() {
  const t = useTranslations("LoanDetails");
  const locale = useLocale();
  const params = useParams<{ loanId: string }>();
  const loanId = params.loanId;
  const [isRefinanceOpen, setIsRefinanceOpen] = useState(false);
  const [isExtensionOpen, setIsExtensionOpen] = useState(false);
  const realtimeStatus = useLoanStream(loanId);
  const { data: loan, isLoading, isError } = useLoan(loanId);
  const amortizationQuery = useLoanAmortizationSchedule(loanId, {
    retry: false,
  });
  const { data: events, isLoading: eventsLoading, isError: eventsError } = useLoanEvents(loanId);

  if (isLoading) {
    return <LoanDetailSkeleton />;
  }

  if (isError) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6 text-sm text-danger">
        {t("loadError")}
      </section>
    );
  }

  if (!loan) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-2xl font-medium text-fg">{t("notFound.title")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("notFound.description", { id: loanId })}</p>
        <Link href={`/${locale}/loans`} className={`${secondaryAction} mt-6`}>
          {t("notFound.back")}
        </Link>
      </section>
    );
  }

  const loanData = loan;
  const latestTxHash = loanData.events.find((event) => Boolean(event.txHash))?.txHash;
  const nextDeadline = (loanData as unknown as { nextPaymentDeadline?: string })
    .nextPaymentDeadline;
  const daysRemaining = getDaysRemaining(nextDeadline);
  const normalizedStatus = String(loan.status).toLowerCase();
  const canManageApprovedLoan = normalizedStatus === "approved" || normalizedStatus === "active";
  const canRepay =
    loan.status !== "repaid" && loan.status !== "defaulted" && loan.status !== "liquidated";

  function exportCsv() {
    const sourceEvents = events ?? loanData.events;
    const rows = sourceEvents.map((event) => ({
      date: event.timestamp,
      type: event.type,
      amount: event.amount,
      asset: "USD",
      status: loanData.status,
      transactionHash: event.txHash ?? "",
    }));

    downloadCsv(`loan-${loanId}.csv`, rowsToCsv(rows));
  }

  const panel = "rounded-2xl border border-line bg-surface";

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium text-fg">
            {t("loanNumber", { id: loanId })}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${REALTIME_DOT[realtimeStatus] ?? "bg-fg-muted"}`}
              />
              {realtimeStatus === "connected"
                ? t("realtime.connected")
                : realtimeStatus === "polling"
                  ? t("realtime.polling")
                  : realtimeStatus === "disconnected"
                    ? t("realtime.disconnected")
                    : t("realtime.connecting")}
            </span>
            {loan.interestRate > 0 && (
              <span>
                {t("meta.interestRate")}{" "}
                <span className="tabular-nums text-fg">{loan.interestRate.toFixed(2)}%</span>
              </span>
            )}
            {loan.requestedAt && (
              <span>
                {t("meta.requested")}{" "}
                <span className="text-fg">{formatDate(loan.requestedAt, locale)}</span>
              </span>
            )}
            {loan.approvedAt && (
              <span>
                {t("meta.approved")}{" "}
                <span className="text-fg">{formatDate(loan.approvedAt, locale)}</span>
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!events || events.length === 0}
            className={`${secondaryAction} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {t("exportCsv")}
          </button>
          {canManageApprovedLoan && (
            <>
              <button
                type="button"
                onClick={() => setIsRefinanceOpen(true)}
                className={secondaryAction}
              >
                {t("actions.refinance")}
              </button>
              <button
                type="button"
                onClick={() => setIsExtensionOpen(true)}
                className={secondaryAction}
              >
                {t("actions.requestExtension")}
              </button>
            </>
          )}
          {canRepay && (
            <Link
              href={`/${locale}/repay/${loanId}`}
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover"
            >
              {t("makePayment")}
            </Link>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <article className={`${panel} space-y-8 p-6`}>
          <div>
            <h2 className="sr-only">{t("plan.title")}</h2>
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              {[
                [t("plan.principal"), formatCurrency(loan.principal, locale)],
                [t("plan.interestAccrued"), formatCurrency(loan.accruedInterest, locale)],
                [t("plan.totalRepaid"), formatCurrency(loan.totalRepaid, locale)],
                [t("plan.totalOwed"), formatCurrency(loan.totalOwed, locale)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-fg-muted">{label}</p>
                  <p className="mt-1 text-xl font-medium tabular-nums text-fg">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <RepaymentProgress
                totalRepaid={loan.totalRepaid}
                totalOwed={loan.totalOwed}
                status={loan.status}
              />
            </div>
          </div>

          <div>
            <h2 className="text-sm font-medium text-fg">{t("timeline.title")}</h2>
            <div className="mt-3">
              {eventsLoading ? (
                <div className="animate-pulse space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-4 w-48 rounded bg-subtle" />
                  ))}
                </div>
              ) : eventsError ? (
                <p className="text-sm text-danger">{t("timeline.error")}</p>
              ) : events && events.length > 0 ? (
                <LoanTimeline events={events} />
              ) : (
                <p className="text-sm text-fg-muted">{t("timeline.empty")}</p>
              )}
            </div>
          </div>

          {amortizationQuery.data && (
            <RepaymentScheduleTable
              amortization={amortizationQuery.data}
              title={t("amortization.title")}
              description={t("amortization.description")}
              compact
            />
          )}

          {amortizationQuery.isError && (
            <p className="text-sm text-fg-muted">{t("amortization.unavailable")}</p>
          )}
        </article>

        <aside className="space-y-6">
          <LoanHealth
            loan={loan}
            isLoading={isLoading}
            isError={isError}
            topUpHref="#collateral-top-up"
            labels={{
              title: t("health.title"),
              loading: t("health.loading"),
              unavailableTitle: t("health.unavailableTitle"),
              unavailableDescription: t("health.unavailableDescription"),
              collateral: t("health.collateral"),
              totalDebt: t("health.totalDebt"),
              threshold: t("health.threshold"),
              sourceContract: t("health.sourceContract"),
              sourceBackend: t("health.sourceBackend"),
              sourceDerived: t("health.sourceDerived"),
              cta: t("health.cta"),
              states: {
                healthy: t("health.states.healthy"),
                watch: t("health.states.watch"),
                atRisk: t("health.states.atRisk"),
              },
              descriptions: {
                healthy: t("health.descriptions.healthy"),
                watch: t("health.descriptions.watch"),
                atRisk: t("health.descriptions.atRisk"),
              },
            }}
          />

          <dl className={`${panel} space-y-4 p-5 text-sm`}>
            {loan.status === "active" && daysRemaining !== null && (
              <div>
                <dt className="text-xs text-fg-muted">{t("nextPayment.title")}</dt>
                <dd
                  className={`mt-1 font-medium ${
                    daysRemaining <= 3
                      ? "text-danger"
                      : daysRemaining <= 7
                        ? "text-warning"
                        : "text-fg"
                  }`}
                >
                  {daysRemaining <= 0
                    ? t("nextPayment.overdue")
                    : daysRemaining === 1
                      ? t("nextPayment.tomorrow")
                      : t("nextPayment.days", { days: daysRemaining })}
                  {nextDeadline && (
                    <span className="ml-2 font-normal text-fg-muted">
                      {new Date(nextDeadline).toLocaleDateString(locale, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-fg-muted">{t("collateral.title")}</dt>
              <dd className="mt-1 text-fg">
                {loan.status === "liquidated"
                  ? t("collateral.liquidated")
                  : loan.status === "defaulted"
                    ? t("collateral.defaulted")
                    : loan.status === "repaid"
                      ? t("collateral.repaid")
                      : t("collateral.held")}
              </dd>
            </div>
            {latestTxHash && (
              <div>
                <dt className="text-xs text-fg-muted">{t("latestTransaction")}</dt>
                <dd className="mt-1">
                  <TxHashLink txHash={latestTxHash} />
                </dd>
              </div>
            )}
          </dl>
        </aside>
      </div>

      <RefinanceLoanModal
        isOpen={isRefinanceOpen}
        onClose={() => setIsRefinanceOpen(false)}
        onSuccess={() => {
          amortizationQuery.refetch();
        }}
        loanId={loanId}
        currentPrincipal={loan.principal}
        currentInterestRate={loan.interestRate}
        title={t("refinance.title")}
        submitLabel={t("refinance.submit")}
        cancelLabel={t("common.cancel")}
        principalLabel={t("refinance.principal")}
        interestRateLabel={t("refinance.interestRate")}
        termLabel={t("refinance.term")}
        previewTitle={t("refinance.previewTitle")}
        previewDescription={t("refinance.previewDescription")}
        busyLabel={t("common.confirming")}
      />

      <ExtensionLoanModal
        isOpen={isExtensionOpen}
        onClose={() => setIsExtensionOpen(false)}
        onSuccess={() => {
          amortizationQuery.refetch();
        }}
        loanId={loanId}
        currentDueDate={nextDeadline}
        title={t("extension.title")}
        submitLabel={t("extension.submit")}
        cancelLabel={t("common.cancel")}
        ledgersLabel={t("extension.extraLedgers")}
        newDueDateLabel={t("extension.newDueDate")}
        busyLabel={t("common.confirming")}
      />
    </section>
  );
}
