"use client";

import { LoanStatusBadge } from "./LoanStatusBadge";

interface RepaymentProgressProps {
  totalRepaid: number;
  totalOwed: number;
  status: "active" | "repaid" | "defaulted" | "pending" | "liquidated";
}

export function RepaymentProgress({ totalRepaid, totalOwed, status }: RepaymentProgressProps) {
  const total = totalRepaid + totalOwed;
  const progress = total > 0 ? Math.min((totalRepaid / total) * 100, 100) : 100;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-xs text-fg-muted">
        <span className="flex items-center gap-3">
          Repayment progress
          <LoanStatusBadge status={status} />
        </span>
        <span className="tabular-nums text-fg">{progress.toFixed(1)}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
