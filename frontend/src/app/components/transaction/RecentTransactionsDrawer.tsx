"use client";

import { useState } from "react";
import { Clock3, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMyTransactions } from "../../hooks/useApi";
import { useUserStore } from "../../stores/useUserStore";
import { TxHashLink } from "../ui/TxHashLink";

// One bad timestamp must not throw: the drawer lives in the header, so a
// RangeError here takes down the whole app shell.
export function formatDate(value: string | null | undefined) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function RecentTransactionsDrawer() {
  const t = useTranslations("RecentTransactions");
  const [open, setOpen] = useState(false);
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const { data, isLoading, isError } = useMyTransactions({
    limit: 20,
    enabled: open && isAuthenticated,
  });
  const transactions = data?.items ?? [];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-line text-fg transition-colors hover:bg-subtle"
      >
        <Clock3 className="h-5 w-5" aria-hidden="true" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={t("close")}
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-fg">{t("title")}</h2>
                <p className="text-sm text-fg-muted">{t("description")}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                className="rounded-lg p-2 text-fg-muted hover:bg-subtle"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {isLoading ? (
                <p className="text-sm text-fg-muted">{t("loading")}</p>
              ) : isError ? (
                <p className="text-sm text-danger">{t("error")}</p>
              ) : transactions.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-fg-muted">
                  {t("empty")}
                </p>
              ) : (
                <ul className="space-y-3">
                  {transactions.map((transaction) => (
                    <li key={transaction.id} className="rounded-2xl border border-line p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold capitalize text-fg">
                            {transaction.transactionType}
                          </p>
                          <p className="text-xs text-fg-muted">
                            {formatDate(transaction.submittedAt)}
                          </p>
                        </div>
                        <span className="rounded-full bg-subtle px-2 py-1 text-xs font-medium text-fg-muted">
                          {transaction.status}
                        </span>
                      </div>
                      <div className="mt-3">
                        <TxHashLink txHash={transaction.txHash} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
