"use client";

import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "./Button";

export type TransactionStatusState =
  | "idle"
  | "signing"
  | "submitting"
  | "polling"
  | "success"
  | "error"
  | "cancelled";

interface TransactionStatusTrackerProps {
  state: TransactionStatusState;
  title: string;
  message: string;
  txHash?: string | null;
  guidance?: string;
  retryLabel?: string;
  onRetry?: () => void;
  onCancel?: () => void;
  disabled?: boolean;
}

function getProgress(state: TransactionStatusState): number {
  switch (state) {
    case "signing":
      return 25;
    case "submitting":
      return 55;
    case "polling":
      return 85;
    case "success":
      return 100;
    default:
      return 0;
  }
}

export function TransactionStatusTracker({
  state,
  title,
  message,
  txHash,
  guidance,
  retryLabel = "Retry",
  onRetry,
  onCancel,
  disabled,
}: TransactionStatusTrackerProps) {
  if (state === "idle") {
    return null;
  }

  const isPending = state === "signing" || state === "submitting" || state === "polling";
  const isError = state === "error";
  const isSuccess = state === "success";
  const isCancelled = state === "cancelled";
  const progress = getProgress(state);

  return (
    <section aria-live="polite" className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        {isPending && (
          <div role="status">
            <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-link" />
            <span className="sr-only">Loading...</span>
          </div>
        )}
        {isSuccess && <CheckCircle2 className="mt-0.5 h-5 w-5 text-ok" />}
        {isError && <XCircle className="mt-0.5 h-5 w-5 text-danger" />}
        {isCancelled && <AlertTriangle className="mt-0.5 h-5 w-5 text-warning" />}

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="text-sm font-semibold text-fg">{title}</h3>
            <p className="text-sm text-fg-muted">{message}</p>
          </div>

          {isPending && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full bg-support transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {txHash && (
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs text-link underline underline-offset-2"
            >
              View on-chain transaction
            </a>
          )}

          {guidance && <p className="text-xs text-fg-muted">{guidance}</p>}

          <div className="flex flex-wrap gap-2 pt-1">
            {isPending && onCancel && (
              <Button variant="outline" size="sm" onClick={onCancel} disabled={disabled}>
                Cancel
              </Button>
            )}

            {(isError || isCancelled) && onRetry && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onRetry}
                disabled={disabled}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                {retryLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
