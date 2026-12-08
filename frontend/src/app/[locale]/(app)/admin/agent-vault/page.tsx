"use client";

import { useTranslations } from "next-intl";
import { useUserStore } from "../../../../stores/useUserStore";
import { AgentVaultActions } from "../../../../components/agent/AgentVaultActions";

export default function AdminAgentVaultPage() {
  const t = useTranslations("AdminAgentVault");
  const role = useUserStore((state) => state.user?.role);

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
      <AgentVaultActions
        actions={["mint-float"]}
        requireTarget
        titleKey="vaultCashIn"
        descriptionKey="operatorDescription"
      />
    </div>
  );
}
