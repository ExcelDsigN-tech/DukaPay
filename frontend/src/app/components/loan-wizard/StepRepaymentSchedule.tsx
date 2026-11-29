"use client";

import { Loader2 } from "lucide-react";
import { Button } from "../ui/Button";
import { useLoanAmortizationPreview, useLoanAmortizationSchedule } from "../../hooks/useApi";
import { RepaymentScheduleTable } from "./RepaymentScheduleTable";
import type { LoanWizardData } from "./LoanApplicationWizard";

interface StepRepaymentScheduleProps {
  data: LoanWizardData;
  loanId?: string;
  onNext: () => void;
  onBack: () => void;
}

export function StepRepaymentSchedule({
  data,
  loanId,
  onNext,
  onBack,
}: StepRepaymentScheduleProps) {
  const amortizationQuery = useLoanAmortizationSchedule(loanId, {
    retry: false,
  });
  const amount = Number(data.amount);
  const previewQuery = useLoanAmortizationPreview(
    !loanId && Number.isFinite(amount) && amount > 0
      ? { amount, termDays: data.termDays }
      : undefined,
    {
      retry: false,
    },
  );
  const amortization = loanId ? amortizationQuery.data : previewQuery.data;
  const hasRequestedSchedule = Boolean(loanId);
  const hasPreviewSchedule = !loanId && Number.isFinite(amount) && amount > 0;
  const isLoading = loanId ? amortizationQuery.isLoading : previewQuery.isLoading;
  const isError = loanId ? amortizationQuery.isError : previewQuery.isError;

  const actions = (
    <div className="flex gap-3">
      <Button variant="outline" onClick={onBack} className="w-full">
        Back
      </Button>
      <Button onClick={onNext} className="w-full">
        Continue to collateral
      </Button>
    </div>
  );

  return (
    <section className="space-y-6 rounded-2xl border border-line bg-surface p-6">
      {amortization ? (
        <RepaymentScheduleTable
          amortization={amortization}
          description="How each payment splits between principal and interest."
          showSummaryCards={false}
        />
      ) : (
        <div>
          <h2 className="text-sm font-medium text-fg">Repayment schedule</h2>
          {isLoading && (
            <p className="mt-2 flex items-center gap-2 text-sm text-fg-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading the schedule…
            </p>
          )}
          {!hasRequestedSchedule && !hasPreviewSchedule && (
            <p className="mt-2 text-sm text-fg-muted">
              Enter a valid amount and term to see the schedule.
            </p>
          )}
          {isError && <p className="mt-2 text-sm text-warning">Could not load the schedule.</p>}
        </div>
      )}

      {actions}
    </section>
  );
}
