"use client";

import { useTranslations } from "next-intl";
import { useUserStore } from "../../../../stores/useUserStore";
import { useFeatureFlags, useUpdateFeatureFlag } from "../../../../hooks/useApi";
import { StatusIndicator } from "../../../../components/ui/StatusIndicator";

export default function AdminFeatureFlagsPage() {
  const t = useTranslations("AdminFeatureFlags");
  const role = useUserStore((state) => state.user?.role);
  const { data, isLoading, isError } = useFeatureFlags();
  const { mutateAsync: updateFlag } = useUpdateFeatureFlag();

  if (role && role !== "admin" && role !== "super_admin") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("forbidden")}
        </div>
      </div>
    );
  }

  const handleToggle = async (flagKey: string, current: boolean) => {
    await updateFlag({ key: flagKey, enabled: !current });
  };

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
        <section className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="min-w-full divide-y divide-line">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("flag")}
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("name")}
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("scope")}
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-fg-muted">
                  {t("status")}
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-fg-muted">
                  {t("actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.flags.map((flag) => (
                <tr key={flag.key}>
                  <td className="px-4 py-3">
                    <code className="font-mono text-xs text-fg">{flag.key}</code>
                  </td>
                  <td className="px-4 py-3 text-sm text-fg">{flag.name}</td>
                  <td className="px-4 py-3 text-xs text-fg-muted">{flag.scope}</td>
                  <td className="px-4 py-3 text-center">
                    <StatusIndicator
                      label={flag.enabled ? t("enabled") : t("disabled")}
                      tone={flag.enabled ? "success" : "neutral"}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggle(flag.key, flag.enabled)}
                      className="text-sm font-medium text-link hover:underline"
                    >
                      {flag.enabled ? t("disable") : t("enable")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
