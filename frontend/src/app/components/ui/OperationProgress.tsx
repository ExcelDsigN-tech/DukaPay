"use client";

import {
  AlertCircle,
  CheckCircle2,
  Loader,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
  Send,
  Clock,
} from "lucide-react";
import { OptimisticUIStore, type TransactionStatus } from "../../hooks/useOptimisticUI";
import clsx from "clsx";

interface OperationProgressProps {
  transaction?: ReturnType<OptimisticUIStore["getTransaction"]>;
  type?: "deposit" | "withdrawal" | "repayment" | "generic";
}

const statusColors: Record<TransactionStatus, { border: string; bg: string; text: string }> = {
  idle: { border: "border-line", bg: "bg-subtle", text: "text-fg" },
  pending: { border: "border-line", bg: "bg-surface", text: "text-fg" },
  signing: { border: "border-line", bg: "bg-surface", text: "text-fg" },
  submitted: { border: "border-line", bg: "bg-surface", text: "text-fg" },
  confirming: { border: "border-line", bg: "bg-surface", text: "text-fg" },
  confirmed: { border: "border-line", bg: "bg-surface", text: "text-ok" },
  queued: { border: "border-line", bg: "bg-surface", text: "text-fg" },
  failed: { border: "border-line", bg: "bg-surface", text: "text-danger" },
};

const statusIcons: Record<TransactionStatus, React.ReactNode> = {
  idle: null,
  pending: <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-warning" />,
  signing: <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-warning" />,
  submitted: <Send aria-hidden="true" className="h-5 w-5 text-fg-muted" />,
  confirming: <Loader aria-hidden="true" className="h-5 w-5 animate-spin text-fg-muted" />,
  confirmed: <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-ok" />,
  // Queued offline: the clock reads as "waiting", not "done", and must not
  // spin: nothing is in flight until the service worker replays it.
  queued: <Clock aria-hidden="true" className="h-5 w-5 text-warning" />,
  failed: <AlertCircle aria-hidden="true" className="h-5 w-5 text-danger" />,
};

export function OperationProgress({ transaction, type = "generic" }: OperationProgressProps) {
  if (!transaction) return null;

  const { status, message, progress, error, txHash } = transaction;
  const colors = statusColors[status] || statusColors.idle;

  const getTypeIcon = () => {
    switch (type) {
      case "deposit":
        return <ArrowUpRight aria-hidden="true" className="h-4 w-4" />;
      case "withdrawal":
        return <ArrowDownLeft aria-hidden="true" className="h-4 w-4" />;
      default:
        return null;
    }
  };

  // Only show progress bar for non-terminal states. "queued" is terminal for
  // this UI; the replay happens in the background with its own feedback.
  const showProgress =
    status !== "confirmed" && status !== "queued" && status !== "failed" && status !== "idle";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={clsx("rounded-lg border p-4 space-y-2", colors.border, colors.bg, "")}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {statusIcons[status]}
          <div className="flex items-center gap-1">
            {getTypeIcon()}
            <span className={clsx("font-medium text-sm", colors.text, "")}>{message}</span>
          </div>
        </div>

        {/* Show explorer link for submitted, confirming, and confirmed states.
            A queued transaction has no on-chain hash yet, so it gets no link. */}
        {txHash &&
          (status === "submitted" || status === "confirming" || status === "confirmed") && (
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View transaction ${txHash.slice(
                0,
                8,
              )}… on Stellar Explorer (opens in new tab)`}
              className="text-xs text-link hover:underline flex items-center gap-1"
            >
              <Clock className="h-3 w-3" />
              View TX
            </a>
          )}
      </div>

      {showProgress && progress !== undefined && progress > 0 && (
        <div
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Operation progress: ${Math.round(progress)}%`}
          className="overflow-hidden rounded-full bg-subtle h-1.5"
        >
          <div
            className={clsx(
              "h-full transition-[width] duration-300 ease-out",
              status === "signing" && "bg-warning",
              status === "submitted" && "bg-primary",
              status === "confirming" && "bg-primary",
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

interface OperationProgressListProps {
  transactions: Record<string, ReturnType<OptimisticUIStore["getTransaction"]> | undefined>;
}

export function OperationProgressList({ transactions }: OperationProgressListProps) {
  const activeTransactions = Object.entries(transactions)
    .filter(([, tx]) => tx && tx.status !== "idle")
    .sort(([, a], [, b]) => (b?.startTime ?? 0) - (a?.startTime ?? 0));

  if (activeTransactions.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 space-y-2 max-w-sm z-50">
      {activeTransactions.map(([id, tx]) => (
        <OperationProgress key={id} transaction={tx} />
      ))}
    </div>
  );
}
