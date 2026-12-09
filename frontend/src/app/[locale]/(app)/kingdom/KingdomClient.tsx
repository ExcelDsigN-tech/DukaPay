"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Crown,
  FileText,
  SendHorizontal,
  TimerReset,
} from "lucide-react";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  selectWalletAddress,
  selectIsWalletConnected,
  useWalletStore,
} from "../../../stores/useWalletStore";
import { useRemittanceNft } from "../../../hooks/useApi";
import { SkeletonCard } from "../../../components/ui/Skeleton";
import { AchievementsSkeleton } from "../../../components/skeletons/AchievementsSkeleton";
import { KingdomProgressSkeleton } from "../../../components/skeletons/KingdomProgressSkeleton";

const KingdomProgressWidget = dynamic(
  () =>
    import("../../../components/gamification/KingdomProgressWidget").then(
      (m) => m.KingdomProgressWidget,
    ),
  { ssr: false, loading: () => <KingdomProgressSkeleton /> },
);

const AchievementsPanel = dynamic(
  () =>
    import("../../../components/gamification/AchievementsPanel").then((m) => m.AchievementsPanel),
  { ssr: false, loading: () => <AchievementsSkeleton /> },
);

const GamificationSettings = dynamic(
  () =>
    import("../../../components/gamification/GamificationSettings").then(
      (m) => m.GamificationSettings,
    ),
  { ssr: false, loading: () => <SkeletonCard /> },
);

export default function KingdomClient() {
  const t = useTranslations("Kingdom");
  const locale = useLocale();
  const address = useWalletStore(selectWalletAddress);
  const isConnected = useWalletStore(selectIsWalletConnected);
  const {
    data: nft,
    isLoading: isNftLoading,
    isError: isNftError,
  } = useRemittanceNft(address ?? undefined, { enabled: isConnected && Boolean(address) });

  return (
    <div className="min-h-screen p-8 lg:p-12 max-w-7xl mx-auto space-y-8">
      <header>
        <div className="flex items-center gap-3 mb-2">
          <Crown className="h-6 w-6 text-gold" strokeWidth={1.5} aria-hidden="true" />
          <h1 className="text-3xl font-semibold text-fg">{t("title")}</h1>
        </div>
        <p className="text-fg-muted">{t("description")}</p>
      </header>

      <Suspense fallback={<KingdomProgressSkeleton />}>
        <KingdomProgressWidget />
      </Suspense>

      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-fg-muted">{t("nft.eyebrow")}</p>
            <h2 className="mt-1 text-2xl font-semibold text-fg">{t("nft.title")}</h2>
            <p className="mt-2 max-w-2xl text-sm text-fg-muted">{t("nft.description")}</p>
          </div>
          <div className="rounded-xl bg-subtle p-3 text-support">
            <BadgeCheck className="h-6 w-6" />
          </div>
        </div>

        {!isConnected ? (
          <div className="rounded-xl border border-dashed border-line p-6 text-center">
            <p className="text-sm font-semibold text-fg">{t("nft.connectTitle")}</p>
            <p className="mt-2 text-sm text-fg-muted">{t("nft.connectDescription")}</p>
          </div>
        ) : isNftLoading ? (
          <SkeletonCard />
        ) : isNftError ? (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
            {t("nft.error")}
          </div>
        ) : !nft ? (
          <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line p-8 text-center">
            <div className="rounded-xl bg-subtle p-3 text-fg-muted">
              <FileText className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-fg">{t("nft.emptyTitle")}</h3>
              <p className="mt-2 max-w-md text-sm text-fg-muted">{t("nft.emptyDescription")}</p>
            </div>
            <Link
              href={`/${locale}/send-remittance`}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition hover:bg-primary-hover"
            >
              <SendHorizontal className="h-4 w-4" />
              {t("nft.emptyAction")}
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            <div className="rounded-xl border border-line p-5">
              <p className="text-sm text-fg-muted">{t("nft.score")}</p>
              <p className="mt-2 text-5xl font-semibold text-fg">{nft.score}</p>
              <p className="mt-3 text-sm text-fg-muted">{t("nft.historyHash")}</p>
              <p className="mt-1 break-all rounded-lg bg-subtle p-3 font-mono text-xs text-fg-muted">
                {nft.historyHash || t("nft.notAvailable")}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: t("nft.defaultCount"), value: nft.defaultCount, icon: BadgeCheck },
                {
                  label: t("nft.cooldownRemaining"),
                  value: t("nft.ledgers", { count: nft.transferCooldownRemaining }),
                  icon: TimerReset,
                },
                {
                  label: t("nft.lastUpdateLedger"),
                  value: nft.lastUpdateLedger || t("nft.notAvailable"),
                  icon: FileText,
                },
              ].map((item) => (
                <article key={item.label} className="rounded-xl border border-line p-4">
                  <item.icon className="mb-3 h-5 w-5 text-support" />
                  <p className="text-sm text-fg-muted">{item.label}</p>
                  <p className="mt-1 text-lg font-semibold text-fg">{item.value}</p>
                </article>
              ))}
              <a
                href={nft.metadataUri || undefined}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-line p-4 transition hover:border-line-strong hover:bg-subtle sm:col-span-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-fg-muted">{t("nft.metadataUri")}</p>
                    <p className="mt-1 truncate font-mono text-sm font-semibold text-fg">
                      {nft.metadataUri || t("nft.notAvailable")}
                    </p>
                  </div>
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-support" />
                </div>
              </a>
            </div>
          </div>
        )}
      </section>

      <Suspense fallback={<AchievementsSkeleton />}>
        <AchievementsPanel />
      </Suspense>

      <Suspense fallback={<SkeletonCard />}>
        <GamificationSettings />
      </Suspense>
    </div>
  );
}
