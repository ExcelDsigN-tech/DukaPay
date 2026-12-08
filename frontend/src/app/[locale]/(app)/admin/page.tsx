"use client";

import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useUserStore } from "../../../stores/useUserStore";

export default function AdminDashboardPage() {
  const t = useTranslations("AdminDashboard");
  const role = useUserStore((state) => state.user?.role);
  const locale = useLocale();

  if (role && role !== "admin" && role !== "super_admin" && role !== "ops" && role !== "support") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("forbidden")}
        </div>
      </div>
    );
  }

  const sections = [
    {
      key: "users",
      href: `/${locale}/admin/users`,
      titleKey: "usersTitle",
      descKey: "usersDesc",
      roles: ["admin", "super_admin", "ops", "support"],
    },
    {
      key: "system",
      href: `/${locale}/admin/system/health`,
      titleKey: "systemTitle",
      descKey: "systemDesc",
      roles: ["admin", "super_admin", "ops", "support"],
    },
    {
      key: "settlement",
      href: `/${locale}/admin/settlement`,
      titleKey: "settlementTitle",
      descKey: "settlementDesc",
      roles: ["admin", "super_admin", "ops"],
    },
    {
      key: "kyc",
      href: `/${locale}/admin/kyc`,
      titleKey: "kycTitle",
      descKey: "kycDesc",
      roles: ["admin", "super_admin", "ops", "support"],
    },
    {
      key: "featureFlags",
      href: `/${locale}/admin/feature-flags`,
      titleKey: "featureFlagsTitle",
      descKey: "featureFlagsDesc",
      roles: ["admin", "super_admin"],
    },
    {
      key: "disputes",
      href: `/${locale}/admin/disputes`,
      titleKey: "disputesTitle",
      descKey: "disputesDesc",
      roles: ["admin", "super_admin", "ops", "support"],
    },
    {
      key: "governance",
      href: `/${locale}/admin/governance`,
      titleKey: "governanceTitle",
      descKey: "governanceDesc",
      roles: ["admin", "super_admin", "ops"],
    },
    {
      key: "agentVault",
      href: `/${locale}/admin/agent-vault`,
      titleKey: "agentVaultTitle",
      descKey: "agentVaultDesc",
      roles: ["admin"],
    },
  ];

  const accessibleSections = sections.filter((s) => !role || s.roles.includes(role));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("description")}</p>
      </div>

      <section className="grid gap-4 md:grid-cols-2">
        {accessibleSections.map((section) => (
          <Link
            key={section.key}
            href={section.href}
            className="block rounded-xl border border-line bg-surface p-5 transition-colors hover:bg-subtle"
          >
            <h2 className="text-base font-medium text-fg">{t(section.titleKey)}</h2>
            <p className="mt-1 text-sm text-fg-muted">{t(section.descKey)}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
