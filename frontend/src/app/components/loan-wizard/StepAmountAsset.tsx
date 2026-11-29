"use client";

import { useLocale } from "next-intl";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import type { LoanWizardData } from "./LoanApplicationWizard";
import {
  getPrecisionError,
  sanitizeAmountInput,
  formatAmountOnBlur,
  getAssetDecimals,
} from "../../utils/amount";
import { formatCurrency } from "../../utils/formatLocale";

const TERM_OPTIONS = [
  { label: "30 days", days: 30 as const },
  { label: "60 days", days: 60 as const },
  { label: "90 days", days: 90 as const },
];

function formatMoney(value: number, locale: string): string {
  return formatCurrency(value, locale);
}

interface StepAmountAssetProps {
  data: LoanWizardData;
  onChange: (updates: Partial<LoanWizardData>) => void;
  onNext: () => void;
  error: string | null;
  onError: (msg: string | null) => void;
}

export function StepAmountAsset({ data, onChange, onNext, error, onError }: StepAmountAssetProps) {
  const locale = useLocale();
  const amountNumber = Number(data.amount || "0");
  const minAmount = 100;
  const asset = data.asset || "USDC";
  const decimals = getAssetDecimals(asset);
  const precisionError = getPrecisionError(data.amount, asset);

  const validate = (): boolean => {
    if (!data.amount || Number.isNaN(amountNumber) || amountNumber <= 0) {
      onError("Enter a valid loan amount.");
      return false;
    }
    if (precisionError) {
      onError(precisionError);
      return false;
    }
    if (data.maxAmount === 0) {
      onError("Your credit score is below 500 and is not eligible for a loan.");
      return false;
    }
    if (amountNumber < minAmount) {
      onError(`Minimum request amount is ${formatMoney(minAmount, locale)}.`);
      return false;
    }
    if (amountNumber > data.maxAmount) {
      onError(`Maximum eligible amount for your score is ${formatMoney(data.maxAmount, locale)}.`);
      return false;
    }
    onError(null);
    return true;
  };

  const handleContinue = () => {
    if (validate()) onNext();
  };

  return (
    <section className="space-y-6 rounded-2xl border border-line bg-surface p-6">
      <h2 className="text-sm font-medium text-fg">Amount and term</h2>

      <Input
        label={`Amount (${asset})`}
        type="text"
        inputMode="decimal"
        min={minAmount}
        max={data.maxAmount || undefined}
        step={Math.pow(10, -decimals)}
        value={data.amount}
        onChange={(e) => {
          onChange({ amount: sanitizeAmountInput(e.target.value) });
          onError(null);
        }}
        onBlur={(e) => {
          const formatted = formatAmountOnBlur(e.target.value, asset);
          if (formatted && formatted !== e.target.value) {
            onChange({ amount: formatted });
          }
        }}
        placeholder="0.00"
        aria-required="true"
        helperText={
          data.maxAmount === 0
            ? "Not eligible"
            : `Between ${formatMoney(minAmount, locale)} and ${formatMoney(
                data.maxAmount,
                locale,
              )}, up to ${decimals} decimal places`
        }
        error={precisionError || error || undefined}
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-fg">Repayment term</legend>
        <div className="grid grid-cols-3 gap-2">
          {TERM_OPTIONS.map((option) => (
            <button
              key={option.days}
              type="button"
              onClick={() => onChange({ termDays: option.days })}
              className={`h-9 rounded-lg border text-sm transition-colors ${
                data.termDays === option.days
                  ? "border-fg font-medium text-fg"
                  : "border-line text-fg-muted hover:text-fg"
              }`}
              aria-pressed={data.termDays === option.days}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <Button onClick={handleContinue} className="w-full">
        Continue to repayment schedule
      </Button>
    </section>
  );
}
