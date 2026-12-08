"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { RefreshCw, QrCode, ExternalLink } from "lucide-react";
import { CopyButton } from "../../../components/ui/CopyButton";
import { PaginationControls } from "../../../components/ui/PaginationControls";
import { Spinner } from "../../../components/global_ui/Spinner";
import { TransactionsSkeleton } from "../../../components/skeletons/TransactionsSkeleton";
import { ErrorBoundary } from "../../../components/global_ui/ErrorBoundary";
import { downloadCsv, rowsToCsv } from "../../../utils/csv";
import {
  useWalletStore,
  selectWalletAddress,
  selectWalletNetwork,
  selectIsWalletConnected,
} from "../../../stores/useWalletStore";
import { QRCodeSVG } from "qrcode.react";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getHorizonUrl(networkName: string | null | undefined): string {
  const isMainnet =
    networkName?.toLowerCase().includes("mainnet") || networkName?.toLowerCase().includes("public");
  return isMainnet ? "https://horizon.stellar.org" : "https://horizon-testnet.stellar.org";
}

function getExplorerBase(networkName: string | null | undefined): string {
  const isMainnet =
    networkName?.toLowerCase().includes("mainnet") || networkName?.toLowerCase().includes("public");
  return isMainnet
    ? "https://stellar.expert/explorer/public"
    : "https://stellar.expert/explorer/testnet";
}

// ─── Horizon types ─────────────────────────────────────────────────────────────

interface HorizonBalance {
  balance: string;
  asset_type: "native" | "credit_alphanum4" | "credit_alphanum12" | "liquidity_pool_shares";
  asset_code?: string;
  asset_issuer?: string;
}

interface HorizonPayment {
  id: string;
  paging_token: string;
  type: string;
  amount?: string;
  asset_type?: string;
  asset_code?: string;
  from?: string;
  to?: string;
  transaction_hash: string;
  created_at: string;
  source_account?: string;
}

interface HorizonPaymentsPage {
  records: HorizonPayment[];
  nextCursor: string | null;
}

// ─── Horizon data hooks ────────────────────────────────────────────────────────

function useHorizonBalances(address: string, horizonUrl: string) {
  return useQuery<HorizonBalance[]>({
    queryKey: ["horizon", "balances", address, horizonUrl],
    queryFn: async () => {
      const res = await fetch(`${horizonUrl}/accounts/${address}`);
      if (!res.ok) throw new Error(`Horizon returned ${res.status}`);
      const data = await res.json();
      return (data.balances ?? []) as HorizonBalance[];
    },
    staleTime: 30_000,
    retry: 2,
  });
}

const TRANSACTIONS_PER_PAGE = 20;

function useHorizonPayments(address: string, horizonUrl: string, cursor: string | null) {
  return useQuery<HorizonPaymentsPage>({
    queryKey: ["horizon", "payments", address, horizonUrl, cursor],
    queryFn: async () => {
      const queryParams = new URLSearchParams({
        limit: String(TRANSACTIONS_PER_PAGE),
        order: "desc",
        include_failed: "false",
      });

      if (cursor) {
        queryParams.set("cursor", cursor);
      }

      const res = await fetch(
        `${horizonUrl}/accounts/${address}/payments?${queryParams.toString()}`,
      );
      if (!res.ok) throw new Error(`Horizon returned ${res.status}`);
      const data = await res.json();
      const records = (data._embedded?.records ?? []) as HorizonPayment[];
      const lastRecord = records[records.length - 1];
      return {
        records,
        nextCursor:
          records.length === TRANSACTIONS_PER_PAGE ? (lastRecord?.paging_token ?? null) : null,
      };
    },
    staleTime: 30_000,
    retry: 2,
    placeholderData: keepPreviousData,
  });
}

// ─── Page sections ─────────────────────────────────────────────────────────────

const panel = "rounded-2xl border border-line bg-surface";
const quietButton =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50";

function ConnectWalletPrompt() {
  const t = useTranslations("WalletPage");
  return (
    <section className={`${panel} mx-auto max-w-3xl p-8 text-center`}>
      <h1 className="font-display text-xl font-medium text-fg">{t("title")}</h1>
      <p className="mt-2 text-sm text-fg-muted">{t("connectPrompt")}</p>
    </section>
  );
}

function AddressPanel({
  address,
  networkName,
  isSupported,
  explorerBase,
}: {
  address: string;
  networkName?: string;
  isSupported: boolean;
  explorerBase: string;
}) {
  const t = useTranslations("WalletPage");
  const [showQr, setShowQr] = useState(false);

  return (
    <section className={`${panel} p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-fg">{t("address.title")}</h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${isSupported ? "bg-ok" : "bg-warning"}`}
          />
          {networkName ?? t("address.unknownNetwork")}
        </span>
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <p className="break-all font-mono text-sm text-fg">{address}</p>
        <CopyButton value={address} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={`${explorerBase}/account/${address}`}
          target="_blank"
          rel="noopener noreferrer"
          className={quietButton}
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          {t("address.viewOnExplorer")}
        </a>
        <button
          type="button"
          onClick={() => setShowQr((v) => !v)}
          aria-expanded={showQr}
          className={quietButton}
        >
          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
          {showQr ? t("qr.hide") : t("qr.show")}
        </button>
      </div>
      {showQr && (
        <div className="mt-4 inline-block rounded-lg bg-white p-2">
          <QRCodeSVG value={address} size={176} marginSize={2} />
        </div>
      )}
    </section>
  );
}

function BalancesPanel({ address, horizonUrl }: { address: string; horizonUrl: string }) {
  const t = useTranslations("WalletPage.balances");
  const locale = useLocale();
  const {
    data: balances,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useHorizonBalances(address, horizonUrl);

  function assetLabel(b: HorizonBalance): string {
    return b.asset_type === "native" ? "XLM" : (b.asset_code ?? t("unknownAsset"));
  }

  function formatBalance(b: HorizonBalance): string {
    const num = parseFloat(b.balance);
    return isNaN(num) ? b.balance : num.toLocaleString(locale, { maximumFractionDigits: 7 });
  }

  return (
    <section className={`${panel} p-6`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-fg">{t("title")}</h2>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t("refreshLabel")}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {t("refresh")}
        </button>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-8">
          <Spinner type="spin" size={20} />
        </div>
      ) : isError ? (
        <p className="mt-3 text-sm text-danger">{t("error")}</p>
      ) : !balances || balances.length === 0 ? (
        <p className="mt-3 text-sm text-fg-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {balances.map((b, i) => (
            <li key={i} className="flex items-baseline justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-medium text-fg">{assetLabel(b)}</p>
                {b.asset_issuer && (
                  <p className="font-mono text-xs text-fg-muted">
                    {t("issuer")} {b.asset_issuer.slice(0, 6)}…{b.asset_issuer.slice(-4)}
                  </p>
                )}
              </div>
              <p className="text-sm tabular-nums text-fg">{formatBalance(b)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HistoryPanel({
  address,
  horizonUrl,
  explorerBase,
}: {
  address: string;
  horizonUrl: string;
  explorerBase: string;
}) {
  const t = useTranslations("WalletPage.history");
  const locale = useLocale();
  const [page, setPage] = useState(1);
  const [pageCursors, setPageCursors] = useState<Record<number, string | null>>({ 1: null });
  const { data, isLoading, isError } = useHorizonPayments(
    address,
    horizonUrl,
    pageCursors[page] ?? null,
  );
  const payments = data?.records ?? [];
  const totalPages = useMemo(() => {
    const knownPages = Object.keys(pageCursors).length;
    return Math.max(page, data?.nextCursor ? knownPages + 1 : knownPages);
  }, [data?.nextCursor, page, pageCursors]);

  function isInflow(p: HorizonPayment): boolean {
    return p.to === address || (p.type === "create_account" && p.source_account !== address);
  }

  function paymentLabel(p: HorizonPayment): string {
    switch (p.type) {
      case "payment":
        return isInflow(p) ? t("types.received") : t("types.sent");
      case "create_account":
        return t("types.accountCreated");
      case "path_payment_strict_send":
      case "path_payment_strict_receive":
        return t("types.pathPayment");
      default:
        return p.type.replace(/_/g, " ");
    }
  }

  function counterparty(p: HorizonPayment): string {
    const addr = isInflow(p) ? p.from : p.to;
    if (!addr) return "—";
    return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
  }

  function paymentAmount(p: HorizonPayment): string {
    if (!p.amount) return "—";
    const asset = p.asset_type === "native" ? "XLM" : (p.asset_code ?? "");
    return `${parseFloat(p.amount).toLocaleString(locale, { maximumFractionDigits: 7 })} ${asset}`;
  }

  function exportCsv() {
    const today = new Date().toISOString().split("T")[0];
    const rows = payments.map((p) => {
      const asset = p.asset_type === "native" ? "XLM" : (p.asset_code ?? "");
      return {
        date: p.created_at,
        type: paymentLabel(p),
        amount: p.amount ?? "",
        asset,
        status: "success",
        transactionHash: p.transaction_hash,
        stellarExplorerLink: `${explorerBase}/tx/${p.transaction_hash}`,
      };
    });

    downloadCsv(`dukapay-activity-${today}.csv`, rowsToCsv(rows));
  }

  return (
    <section className={panel}>
      <div className="flex items-start justify-between gap-3 px-6 pt-6">
        <div>
          <h2 className="text-sm font-medium text-fg">{t("title")}</h2>
          <p className="mt-1 text-sm text-fg-muted">{t("description")}</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={payments.length === 0 || isLoading || isError}
          className={quietButton}
        >
          {t("exportCsv")}
        </button>
      </div>
      {isLoading ? (
        <div className="px-6 py-4">
          <TransactionsSkeleton />
        </div>
      ) : isError ? (
        <p className="px-6 py-6 text-sm text-danger">{t("error")}</p>
      ) : payments.length === 0 ? (
        <p className="px-6 py-6 text-sm text-fg-muted">{t("empty")}</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 px-6 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-fg first-letter:uppercase">
                    {paymentLabel(p)}
                  </p>
                  <p className="truncate font-mono text-xs text-fg-muted">{counterparty(p)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-right">
                  <div>
                    <p className="text-sm tabular-nums text-fg">
                      {isInflow(p) ? "+" : "−"}
                      {paymentAmount(p)}
                    </p>
                    <p className="text-xs text-fg-muted">{formatDate(p.created_at, locale)}</p>
                  </div>
                  <a
                    href={`${explorerBase}/tx/${p.transaction_hash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1 text-fg-muted transition-colors hover:text-fg"
                    title={t("viewOnExplorer")}
                    aria-label={t("viewOnExplorer")}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </li>
            ))}
          </ul>

          <PaginationControls
            currentPage={page}
            totalPages={totalPages}
            hasPrevious={page > 1}
            hasNext={Boolean(data?.nextCursor)}
            onPageChange={(nextPage) => {
              if (pageCursors[nextPage] !== undefined) {
                setPage(nextPage);
                return;
              }

              if (nextPage === page + 1 && data?.nextCursor) {
                setPageCursors((current) => ({
                  ...current,
                  [nextPage]: data.nextCursor,
                }));
                setPage(nextPage);
              }
            }}
            onPrevious={() => setPage((previous) => Math.max(1, previous - 1))}
            onNext={() => {
              if (data?.nextCursor) {
                setPageCursors((current) => ({
                  ...current,
                  [page + 1]: data.nextCursor,
                }));
                setPage(page + 1);
              }
            }}
            summary={t("summary", { count: payments.length, page })}
            className="px-6 pb-4"
          />
        </>
      )}
    </section>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function WalletPage() {
  const t = useTranslations("WalletPage");
  const isConnected = useWalletStore(selectIsWalletConnected);
  const address = useWalletStore(selectWalletAddress);
  const network = useWalletStore(selectWalletNetwork);

  if (!isConnected || !address) return <ConnectWalletPrompt />;

  const horizonUrl = getHorizonUrl(network?.name);
  const explorerBase = getExplorerBase(network?.name);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
      </header>

      <ErrorBoundary scope="wallet address" variant="section">
        <AddressPanel
          address={address}
          networkName={network?.name}
          isSupported={Boolean(network?.isSupported)}
          explorerBase={explorerBase}
        />
      </ErrorBoundary>

      <ErrorBoundary scope="token balances" variant="section">
        <BalancesPanel address={address} horizonUrl={horizonUrl} />
      </ErrorBoundary>

      <ErrorBoundary scope="transaction history" variant="section">
        <HistoryPanel address={address} horizonUrl={horizonUrl} explorerBase={explorerBase} />
      </ErrorBoundary>
    </div>
  );
}
