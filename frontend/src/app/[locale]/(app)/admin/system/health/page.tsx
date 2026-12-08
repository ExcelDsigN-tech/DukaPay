"use client";

import { useTranslations } from "next-intl";
import { useUserStore } from "../../../../../stores/useUserStore";
import { useAdminSystemHealth, type SystemHealthCheck } from "../../../../../hooks/useApi";
import { StatusIndicator } from "../../../../../components/ui/StatusIndicator";

const TONE = { ok: "success", degraded: "warning", down: "danger" } as const;

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    date,
  );
}

function statusTone(status?: SystemHealthCheck["status"]) {
  return status ? TONE[status] : "neutral";
}

export default function SystemHealthPage() {
  const t = useTranslations("AdminSystemHealth");
  const role = useUserStore((state) => state.user?.role);
  const { data, isLoading, isError } = useAdminSystemHealth();

  if (role && role !== "admin" && role !== "super_admin" && role !== "ops" && role !== "support") {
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
        <p className="text-sm text-fg-muted">{t("loading")}</p>
      ) : isError ? (
        <p className="text-sm text-danger">{t("error")}</p>
      ) : (
        <>
          <section className="rounded-xl border border-line bg-surface p-5">
            <div className="mb-4 flex items-center gap-4">
              <StatusIndicator
                label={data?.status ? t(`status.${data.status}`) : t("status.unknown")}
                tone={statusTone(data?.status)}
                className="text-sm"
              />
              <span className="text-xs text-fg-muted">
                {t("lastChecked")}: {formatDate(data?.timestamp)}
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {data?.checks.map((check) => (
                <div
                  key={check.name}
                  className="flex items-center justify-between rounded-lg border border-line px-4 py-3"
                >
                  <div>
                    <p className="font-mono text-sm text-fg">{check.name}</p>
                    {check.detail && <p className="text-xs text-fg-muted">{check.detail}</p>}
                  </div>
                  <StatusIndicator label={t(`status.${check.status}`)} tone={TONE[check.status]} />
                </div>
              ))}
            </div>
          </section>

          {data?.jobs && Object.keys(data.jobs).length > 0 && (
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-base font-medium text-fg">{t("jobsTitle")}</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {Object.entries(data.jobs).map(([name, metrics]) => {
                  const m = metrics as {
                    lastRunAt?: string | null;
                    lastSuccessAt?: string | null;
                    failuresTotal?: number;
                  };
                  return (
                    <div key={name} className="rounded-lg border border-line px-4 py-3">
                      <p className="font-mono text-sm text-fg">{name}</p>
                      <p className="mt-1 text-xs text-fg-muted">
                        {t("lastRun")}: {formatDate(m?.lastRunAt)}
                      </p>
                      <p className="text-xs tabular-nums text-fg-muted">
                        {t("failures")}: {m?.failuresTotal ?? 0}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
