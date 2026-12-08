"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useUserStore } from "../../../../stores/useUserStore";
import { useTriggerSettlement } from "../../../../hooks/useApi";
import { Button } from "../../../../components/ui/Button";
import { Input } from "../../../../components/ui/Input";

export default function AdminSettlementPage() {
  const t = useTranslations("AdminSettlement");
  const role = useUserStore((state) => state.user?.role);
  const { mutate: trigger, isPending, isSuccess, data } = useTriggerSettlement();

  const [loanIdsInput, setLoanIdsInput] = useState("");
  const [force, setForce] = useState(false);

  if (role && role !== "admin" && role !== "super_admin" && role !== "ops") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("forbidden")}
        </div>
      </div>
    );
  }

  const handleTrigger = async () => {
    const loanIds = loanIdsInput
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .map(Number);

    if (loanIds.length > 0 && loanIds.some((n) => !Number.isInteger(n) || n <= 0)) {
      return;
    }

    await trigger({ loanIds: loanIds.length > 0 ? loanIds : undefined, force });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("description")}</p>
      </div>

      <section className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <Input
          id="loanIds"
          label={t("loanIdsLabel")}
          placeholder={t("loanIdsPlaceholder")}
          helperText={t("loanIdsHelp")}
          value={loanIdsInput}
          onChange={(e) => setLoanIdsInput(e.target.value)}
        />

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          <span className="text-sm text-fg">{t("forceLabel")}</span>
        </label>

        <Button onClick={handleTrigger} disabled={isPending}>
          {isPending ? t("triggering") : t("triggerButton")}
        </Button>
      </section>

      {isSuccess && data && (
        <section className="rounded-xl border border-line bg-surface p-4">
          <p className="text-sm font-medium text-ok">{t("success")}</p>
          {data.details && (
            <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-subtle p-3 font-mono text-xs text-fg">
              {JSON.stringify(data.details, null, 2)}
            </pre>
          )}
        </section>
      )}
    </div>
  );
}
