"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, ArrowRight, Inbox, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys, useAdminDisputes, type AdminDispute } from "../../../../hooks/useApi";
import { useSSE } from "../../../../hooks/useSSE";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { NEXT_PUBLIC_API_URL } from "../../../../lib/apiConfig";
import { useAdminGuard } from "./useAdminGuard";

function summarize(reason: string) {
  return reason.length > 120 ? `${reason.slice(0, 117)}...` : reason;
}

function formatDate(value: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function DisputesTable({ disputes }: { disputes: AdminDispute[] }) {
  const t = useTranslations("AdminDisputes");
  const locale = useLocale();

  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table className="min-w-full divide-y divide-line text-sm">
        <thead className="text-left text-xs font-medium text-fg-muted">
          <tr>
            <th className="px-4 py-3 font-medium">{t("table.borrower")}</th>
            <th className="px-4 py-3 font-medium">{t("table.loanId")}</th>
            <th className="px-4 py-3 font-medium">{t("table.reason")}</th>
            <th className="px-4 py-3 font-medium">{t("table.submitted")}</th>
            <th className="px-4 py-3 text-right font-medium">{t("table.action")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {disputes.map((dispute) => (
            <tr key={dispute.id} className="align-top">
              <td className="max-w-56 px-4 py-4 font-mono text-xs text-fg-muted">
                <span className="block truncate" title={dispute.borrower}>
                  {dispute.borrower}
                </span>
              </td>
              <td className="px-4 py-4 font-medium tabular-nums text-fg">#{dispute.loanId}</td>
              <td className="max-w-md px-4 py-4 text-fg">{summarize(dispute.reason)}</td>
              <td className="whitespace-nowrap px-4 py-4 text-fg-muted">
                {formatDate(dispute.submittedAt ?? dispute.createdAt)}
              </td>
              <td className="px-4 py-4 text-right">
                <Link
                  href={`/${locale}/admin/disputes/${dispute.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover"
                >
                  {t("review")}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminDisputesPage() {
  const t = useTranslations("AdminDisputes");
  const queryClient = useQueryClient();
  const { isAdmin, isChecking } = useAdminGuard();
  const disputesQuery = useAdminDisputes({ enabled: isAdmin });

  useSSE<{ eventType?: string; type?: string }>({
    url: isAdmin ? `${NEXT_PUBLIC_API_URL}/api/events/stream` : null,
    onMessage: (event) => {
      const eventType = event.eventType ?? event.type ?? "";
      if (/dispute|default/i.test(eventType)) {
        queryClient.invalidateQueries({ queryKey: queryKeys.adminDisputes.all() });
      }
    },
  });

  if (isChecking || !isAdmin) {
    return <div className="text-sm text-fg-muted">{t("checkingAccess")}</div>;
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-fg-muted">{t("description")}</p>
        </div>
        <Button
          variant="outline"
          onClick={() => disputesQuery.refetch()}
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
        >
          {t("refresh")}
        </Button>
      </header>

      {disputesQuery.isLoading ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-fg-muted">
          {t("loading")}
        </div>
      ) : disputesQuery.isError ? (
        <EmptyState
          icon={AlertTriangle}
          title={t("error.title")}
          description={t("error.description")}
          className="rounded-xl border border-line bg-surface"
        />
      ) : (disputesQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={t("empty.title")}
          description={t("empty.description")}
          className="rounded-xl border border-line bg-surface"
        />
      ) : (
        <DisputesTable disputes={disputesQuery.data ?? []} />
      )}
    </section>
  );
}
