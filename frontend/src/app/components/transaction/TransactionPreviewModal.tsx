"use client";

import * as React from "react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { maskAddress } from "../../utils/address";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface TransactionOperation {
  type: string;
  description: string;
  amount?: string;
  token?: string;
  from?: string;
  to?: string;
  details?: Record<string, string | number>;
}

export interface BalanceChange {
  token: string;
  change: string;
  isPositive: boolean;
}

// No fee field: nothing here can estimate it, and the wallet shows the real
// fee when the user signs.
export interface TransactionPreviewData {
  operations: TransactionOperation[];
  balanceChanges: BalanceChange[];
  network: string;
  contractAddress?: string;
}

interface TransactionPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  data: TransactionPreviewData;
  isLoading?: boolean;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function TransactionPreviewModal({
  isOpen,
  onClose,
  onConfirm,
  data,
  isLoading = false,
}: TransactionPreviewModalProps) {
  const [hasAcknowledged, setHasAcknowledged] = React.useState(false);

  // Reset acknowledgment when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setHasAcknowledged(false);
    }
  }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Review transaction" className="max-w-xl">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 text-xs text-fg-muted">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ok" />
            {data.network}
          </span>
          {data.contractAddress && (
            <span className="font-mono">{maskAddress(data.contractAddress)}</span>
          )}
        </div>

        <ol className="divide-y divide-line rounded-lg border border-line">
          {data.operations.map((operation, index) => (
            <li key={index} className="p-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm font-medium text-fg">{operation.type}</span>
                {operation.amount && (
                  <span className="text-base font-medium tabular-nums text-fg">
                    {operation.amount} {operation.token}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-fg-muted">{operation.description}</p>
              {operation.details && Object.keys(operation.details).length > 0 && (
                <dl className="mt-3 space-y-1 text-xs">
                  {Object.entries(operation.details).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4">
                      <dt className="text-fg-muted">{key}</dt>
                      <dd className="tabular-nums text-fg">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>

        {data.balanceChanges.length > 0 && (
          <div>
            <h4 className="text-xs text-fg-muted">Balance changes</h4>
            <dl className="mt-2 divide-y divide-line text-sm">
              {data.balanceChanges.map((change, index) => (
                <div key={index} className="flex items-center justify-between py-2">
                  <dt className="text-fg">{change.token}</dt>
                  <dd className="tabular-nums text-fg">
                    {change.isPositive ? "+" : ""}
                    {change.change}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <p className="text-sm text-fg-muted">
          Signed transactions cannot be reversed. Check the details above, and never share your
          secret key or recovery phrase.
        </p>

        <label className="flex cursor-pointer items-start gap-3 text-sm text-fg">
          <input
            type="checkbox"
            checked={hasAcknowledged}
            onChange={(e) => setHasAcknowledged(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-[var(--color-primary)]"
          />
          I have checked the details and understand this cannot be undone
        </label>

        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} disabled={isLoading} className="flex-1">
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={!hasAcknowledged || isLoading}
            isLoading={isLoading}
            className="flex-1"
          >
            {isLoading ? "Processing…" : "Sign transaction"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
