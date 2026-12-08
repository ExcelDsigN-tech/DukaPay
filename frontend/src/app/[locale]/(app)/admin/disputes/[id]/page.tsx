"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ExternalLink } from "lucide-react";
import {
  useAdminDispute,
  useResolveAdminDispute,
  type AdminDispute,
} from "../../../../../hooks/useApi";
import { Button } from "../../../../../components/ui/Button";
import { Modal } from "../../../../../components/ui/Modal";
import { useAdminGuard } from "../useAdminGuard";

type ResolutionAction = "resolve" | "reject";

function formatDate(value?: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatAmount(value?: number) {
  if (value === undefined) return "-";
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 7,
  }).format(value);
}

function LoanSummary({ dispute }: { dispute: AdminDispute }) {
  const t = useTranslations("AdminDisputes.detail.loan");
  const locale = useLocale();
  const loan = dispute.loan;

  const rows = [
    [t("principal"), formatAmount(loan?.principal)],
    [t("totalOwed"), formatAmount(loan?.totalOwed)],
    [t("totalRepaid"), formatAmount(loan?.totalRepaid)],
    [t("status"), loan?.status ?? dispute.status],
    [t("nextPayment"), formatDate(loan?.nextPaymentDeadline)],
  ];

  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-medium text-fg">{t("title")}</h2>
        <Link
          href={`/${locale}/loans/${dispute.loanId}`}
          className="inline-flex items-center gap-2 text-sm font-medium text-link hover:underline"
        >
          {t("openLoan")}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-subtle p-4">
            <dt className="text-xs text-fg-muted">{label}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums text-fg">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function AdminDisputeDetailPage() {
  const t = useTranslations("AdminDisputes.detail");
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const locale = useLocale();
  const { isAdmin, isChecking } = useAdminGuard();
  const disputeQuery = useAdminDispute(params?.id, { enabled: isAdmin && Boolean(params?.id) });
  const resolveDispute = useResolveAdminDispute();
  const [note, setNote] = useState("");
  const [pendingAction, setPendingAction] = useState<ResolutionAction | null>(null);

  const noteIsValid = note.trim().length >= 5;
  const dispute = disputeQuery.data;
  const modalCopy = useMemo(() => {
    if (pendingAction === "resolve") {
      return {
        title: t("modal.confirmTitle"),
        description: t("modal.confirmDescription"),
      };
    }
    return {
      title: t("modal.reverseTitle"),
      description: t("modal.reverseDescription"),
    };
  }, [pendingAction, t]);

  async function submitResolution() {
    if (!pendingAction || !params?.id || !noteIsValid) return;
    await resolveDispute.mutateAsync({
      id: params.id,
      action: pendingAction,
      note: note.trim(),
    });
    setPendingAction(null);
    router.push(`/${locale}/admin/disputes`);
  }

  if (isChecking || !isAdmin) {
    return <div className="text-sm text-fg-muted">{t("loading")}</div>;
  }

  if (disputeQuery.isLoading) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6 text-sm text-fg-muted">
        {t("loading")}
      </div>
    );
  }

  if (disputeQuery.isError || !dispute) {
    return (
      <section className="space-y-4">
        <Link
          href={`/${locale}/admin/disputes`}
          className="inline-flex items-center gap-2 text-sm font-medium text-link hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("back")}
        </Link>
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-fg-muted">
          {t("error")}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <Link
        href={`/${locale}/admin/disputes`}
        className="inline-flex items-center gap-2 text-sm font-medium text-link hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("back")}
      </Link>

      <header className="space-y-2">
        <h1 className="font-display text-2xl font-medium text-fg">
          {t("title", { id: dispute.id })}
        </h1>
        <p className="text-sm text-fg-muted">
          {t("submitted", {
            borrower: dispute.borrower,
            date: formatDate(dispute.submittedAt ?? dispute.createdAt),
          })}
        </p>
      </header>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-base font-medium text-fg">{t("reason")}</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-fg">{dispute.reason}</p>
      </section>

      <LoanSummary dispute={dispute} />

      <section className="rounded-xl border border-line bg-surface p-5">
        <label htmlFor="resolution-note" className="text-sm font-medium text-fg">
          {t("noteLabel")}
        </label>
        <textarea
          id="resolution-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("notePlaceholder")}
          className="mt-2 min-h-32 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring"
        />
        <p className="mt-2 text-xs text-fg-muted">{t("noteHelp")}</p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Button disabled={!noteIsValid} onClick={() => setPendingAction("resolve")}>
            {t("confirmDefault")}
          </Button>
          <Button
            variant="outline"
            disabled={!noteIsValid}
            onClick={() => setPendingAction("reject")}
          >
            {t("reverseDefault")}
          </Button>
        </div>
      </section>

      <Modal
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        title={modalCopy.title}
        size="md"
      >
        <div className="space-y-5">
          <p className="text-sm text-fg-muted">{modalCopy.description}</p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setPendingAction(null)}>
              {t("modal.cancel")}
            </Button>
            <Button onClick={submitResolution} disabled={resolveDispute.isPending}>
              {resolveDispute.isPending ? t("modal.submitting") : t("modal.submit")}
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
