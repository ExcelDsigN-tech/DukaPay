"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useUserStore } from "../../../../stores/useUserStore";
import { useAdminUsers, useKycOverride } from "../../../../hooks/useApi";
import { Button } from "../../../../components/ui/Button";
import { Input } from "../../../../components/ui/Input";
import { StatusIndicator } from "../../../../components/ui/StatusIndicator";

export default function AdminKycPage() {
  const t = useTranslations("AdminKyc");
  const role = useUserStore((state) => state.user?.role);
  const { data, isLoading } = useAdminUsers({ limit: 100 });
  const { mutateAsync: overrideKyc, isPending } = useKycOverride();
  const [targetKey, setTargetKey] = useState("");
  const [verified, setVerified] = useState(true);
  const [level, setLevel] = useState("basic");

  if (role && role !== "admin" && role !== "super_admin" && role !== "ops" && role !== "support") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("forbidden")}
        </div>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (!targetKey) return;
    await overrideKyc({ publicKey: targetKey, verified, level });
    setTargetKey("");
  };

  const handleUserOverride = async (publicKey: string, newVerified: boolean) => {
    await overrideKyc({ publicKey, verified: newVerified, level: "basic" });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("description")}</p>
      </div>

      <section className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <Input
          id="publicKey"
          label={t("publicKeyLabel")}
          placeholder={t("publicKeyPlaceholder")}
          value={targetKey}
          onChange={(e) => setTargetKey(e.target.value)}
          className="font-mono"
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-fg">{t("statusLabel")}</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="kycVerified"
              checked={verified}
              onChange={() => setVerified(true)}
              className="h-4 w-4 accent-primary"
            />
            <span className="text-sm text-fg">{t("verified")}</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="kycVerified"
              checked={!verified}
              onChange={() => setVerified(false)}
              className="h-4 w-4 accent-primary"
            />
            <span className="text-sm text-fg">{t("notVerified")}</span>
          </label>
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="level" className="text-sm font-medium text-fg">
            {t("levelLabel")}
          </label>
          <select
            id="level"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <option value="basic">{t("levelBasic")}</option>
            <option value="enhanced">{t("levelEnhanced")}</option>
            <option value="premium">{t("levelPremium")}</option>
          </select>
        </div>

        <Button onClick={handleSubmit} disabled={isPending || !targetKey}>
          {isPending ? t("applying") : t("applyButton")}
        </Button>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-medium text-fg">{t("userListTitle")}</h2>
        {isLoading ? (
          <p className="text-sm text-fg-muted">{t("loading")}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="min-w-full divide-y divide-line">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                    {t("user")}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                    {t("currentStatus")}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-fg-muted">
                    {t("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.users?.map((user) => (
                  <tr key={user.id}>
                    <td className="px-4 py-3 font-mono text-xs text-fg-muted">
                      {user.publicKey.slice(0, 8)}…{user.publicKey.slice(-4)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusIndicator
                        label={user.kycVerified ? t("verified") : t("notVerified")}
                        tone={user.kycVerified ? "success" : "neutral"}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleUserOverride(user.publicKey, !user.kycVerified)}
                        className={`text-sm font-medium hover:underline ${
                          user.kycVerified ? "text-danger" : "text-link"
                        }`}
                      >
                        {user.kycVerified ? t("revoke") : t("approve")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
