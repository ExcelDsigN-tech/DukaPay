"use client";

import { useTranslations } from "next-intl";
import { useAdminGovernancePending } from "../../../../hooks/useApi";
import { StatusIndicator } from "../../../../components/ui/StatusIndicator";
import { useUserStore } from "../../../../stores/useUserStore";

type Translate = ReturnType<typeof useTranslations<"Governance">>;

function shortAddress(value: string | null | undefined, t: Translate) {
  if (!value) return t("notConfigured");
  return value.length > 14 ? `${value.slice(0, 8)}...${value.slice(-6)}` : value;
}

function timeUntil(value: string | null | undefined, t: Translate) {
  if (!value) return t("notScheduled");
  const deltaMs = new Date(value).getTime() - Date.now();
  if (!Number.isFinite(deltaMs)) return t("unknown");
  if (deltaMs <= 0) return t("executableNow");
  const minutes = Math.ceil(deltaMs / 60_000);
  if (minutes < 60) return t("minutes", { count: minutes });
  return t("hours", { count: Math.ceil(minutes / 60) });
}

function formatDate(value: string | null | undefined, t: Translate) {
  if (!value) return t("notConfigured");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t("unknown");
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    date,
  );
}

export default function GovernancePage() {
  const t = useTranslations("Governance");
  const role = useUserStore((state) => state.user?.role);
  const { data, isLoading, isError } = useAdminGovernancePending();

  if (role && role !== "admin") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("forbidden")}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("description")}</p>
      </div>

      {isLoading ? (
        <section className="rounded-xl border border-line bg-surface p-6">
          <p className="text-sm text-fg-muted">{t("loading")}</p>
        </section>
      ) : isError ? (
        <section className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("error")}
        </section>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-5">
              <p className="text-xs text-fg-muted">{t("currentAdmin")}</p>
              <p className="mt-2 font-mono text-sm text-fg">
                {shortAddress(data?.currentAdmin, t)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-5">
              <p className="text-xs text-fg-muted">{t("targetContract")}</p>
              <p className="mt-2 font-mono text-sm text-fg">
                {shortAddress(data?.targetContract, t)}
              </p>
            </div>
          </section>

          {!data?.pendingProposal ? (
            <section className="rounded-xl border border-dashed border-line-strong p-8 text-center text-sm text-fg-muted">
              {t("empty")}
            </section>
          ) : (
            <section className="rounded-xl border border-line bg-surface p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-sm text-fg-muted">{t("pendingProposal")}</p>
                  <h2 className="mt-1 font-mono text-base font-medium text-fg">
                    {data.pendingProposal.id}
                  </h2>
                  <p className="mt-2 font-mono text-sm text-fg-muted">
                    {shortAddress(data.pendingProposal.proposedAdmin, t)}
                  </p>
                </div>
                <div className="rounded-lg bg-subtle px-4 py-3 text-sm text-fg-muted">
                  <span className="font-medium tabular-nums text-fg">
                    {data.pendingProposal.approvalCount}/{data.pendingProposal.threshold}
                  </span>{" "}
                  {t("approvals")}
                </div>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-xs text-fg-muted">{t("timeToExecutable")}</p>
                  <p className="mt-1 text-sm text-fg">
                    {timeUntil(data.pendingProposal.executableAt, t)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-fg-muted">{t("expiresAt")}</p>
                  <p className="mt-1 text-sm text-fg">
                    {formatDate(data.pendingProposal.expiresAt, t)}
                  </p>
                </div>
              </div>

              <ul className="mt-6 divide-y divide-line rounded-lg border border-line">
                {data.pendingProposal.signers.map((signer) => (
                  <li key={signer.address} className="flex items-center justify-between px-4 py-3">
                    <span className="font-mono text-sm text-fg">
                      {shortAddress(signer.address, t)}
                    </span>
                    <StatusIndicator
                      label={signer.approved ? t("approved") : t("pending")}
                      tone={signer.approved ? "success" : "neutral"}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
