"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { TransactionPreviewModal } from "../transaction/TransactionPreviewModal";
import { useTransactionPreview } from "../../hooks/useTransactionPreview";
import { formatRemittanceSend } from "../../utils/transactionFormatter";
import { isValidStellarAddress } from "../../utils/stellar";
import { AlertCircle, Send, Loader } from "lucide-react";
import { useCreateRemittance } from "../../hooks/useApi";
import { toast } from "sonner";
import {
  buildAmountHelperText,
  getPrecisionError,
  parseAmount,
  sanitizeAmountInput,
  formatAmountOnBlur,
  getAssetDecimals,
} from "../../utils/amount";

interface RemittanceFormProps {
  onSuccess?: () => void;
}

export function RemittanceForm({ onSuccess }: RemittanceFormProps) {
  const t = useTranslations("RemittanceForm");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [token, setToken] = useState("USDC");
  const [deliveryMethod, setDeliveryMethod] = useState<"wallet" | "cash_pickup">("wallet");
  const [recipientRegion, setRecipientRegion] = useState("");
  const [memo, setMemo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const txPreview = useTransactionPreview();
  const mutation = useCreateRemittance();
  const decimals = getAssetDecimals(token);
  const precisionError = getPrecisionError(amount, token);
  const helperText = buildAmountHelperText(amount, token, decimals);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!recipientAddress.trim()) {
      newErrors.recipientAddress = t("errors.recipientRequired");
    } else if (!isValidStellarAddress(recipientAddress)) {
      newErrors.recipientAddress = t("errors.recipientInvalid");
    }

    if (!amount) {
      newErrors.amount = t("errors.amountRequired");
    } else {
      const numAmount = parseAmount(amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        newErrors.amount = t("errors.amountPositive");
      } else if (precisionError) {
        newErrors.amount = precisionError;
      }
    }

    if (memo && memo.length > 28) {
      newErrors.memo = t("errors.memoTooLong");
    }

    if (deliveryMethod === "cash_pickup" && !recipientRegion.trim()) {
      newErrors.recipientRegion = t("errors.regionRequired");
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleAddressChange = (value: string) => {
    setRecipientAddress(value.trim());
    if (errors.recipientAddress) {
      setErrors({ ...errors, recipientAddress: "" });
    }
  };

  const handleAmountChange = (value: string) => {
    setAmount(sanitizeAmountInput(value));
    if (errors.amount) {
      setErrors({ ...errors, amount: "" });
    }
  };

  const handleAmountBlur = (value: string) => {
    const formatted = formatAmountOnBlur(value, token);
    if (formatted && formatted !== value) {
      setAmount(formatted);
    }
  };

  const handleMemoChange = (value: string) => {
    setMemo(value);
    if (errors.memo) {
      setErrors({ ...errors, memo: "" });
    }
  };

  const handleReviewTransaction = async () => {
    if (!validateForm()) {
      toast.error(t("toast.validationTitle"), {
        description: t("toast.validationDescription"),
      });
      return;
    }

    const numAmount = parseAmount(amount);

    const previewData = formatRemittanceSend({
      amount: numAmount,
      recipient: recipientAddress,
      token,
    });

    txPreview.show(previewData, async () => {
      await handleSubmitRemittance(numAmount);
    });
  };

  const handleSubmitRemittance = async (numAmount: number) => {
    try {
      await mutation.mutateAsync({
        amount: numAmount,
        fromCurrency: token,
        toCurrency: token,
        recipientAddress,
        deliveryMethod,
        ...(deliveryMethod === "cash_pickup" ? { recipientRegion: recipientRegion.trim() } : {}),
        memo: memo || undefined,
      });

      toast.success(t("toast.successTitle"), {
        description: t("toast.successDescription"),
      });

      // Reset form
      setRecipientAddress("");
      setAmount("");
      setRecipientRegion("");
      setDeliveryMethod("wallet");
      setMemo("");
      setErrors({});

      onSuccess?.();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : t("toast.errorFallback");
      toast.error(t("toast.errorTitle"), {
        description: errorMessage,
      });
    }
  };

  return (
    <>
      <div className="space-y-6">
        <section className="space-y-6 rounded-2xl border border-line bg-surface p-6">
          <h2 className="sr-only">{t("title")}</h2>
          <Input
            id="recipientAddress"
            label={t("recipient.label")}
            placeholder={t("recipient.placeholder")}
            value={recipientAddress}
            onChange={(e) => handleAddressChange(e.target.value)}
            disabled={mutation.isPending}
            aria-required="true"
            error={errors.recipientAddress || undefined}
            helperText={t("recipient.helper")}
          />

          {/* Delivery Method Selection */}
          <div className="space-y-2">
            <label htmlFor="deliveryMethod" className="block text-sm font-medium text-fg">
              {t("deliveryMethod.label")}
            </label>
            <select
              id="deliveryMethod"
              value={deliveryMethod}
              onChange={(e) => setDeliveryMethod(e.target.value as "wallet" | "cash_pickup")}
              disabled={mutation.isPending}
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              <option value="wallet">{t("deliveryMethod.wallet")}</option>
              <option value="cash_pickup">{t("deliveryMethod.cashPickup")}</option>
            </select>
            <p className="text-xs text-fg-muted">{t("deliveryMethod.helper")}</p>
          </div>

          {deliveryMethod === "cash_pickup" && (
            <Input
              id="recipientRegion"
              label={t("recipientRegion.label")}
              placeholder={t("recipientRegion.placeholder")}
              value={recipientRegion}
              onChange={(e) => {
                setRecipientRegion(e.target.value);
                if (errors.recipientRegion) {
                  setErrors({ ...errors, recipientRegion: "" });
                }
              }}
              disabled={mutation.isPending}
              aria-required="true"
              error={errors.recipientRegion || undefined}
              helperText={t("recipientRegion.helper")}
            />
          )}

          {/* Token Selection */}
          <div className="space-y-2">
            <label htmlFor="token" className="block text-sm font-medium text-fg">
              {t("token.label")}
            </label>
            <select
              id="token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              disabled={mutation.isPending}
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              <option value="USDC">USDC</option>
              <option value="EURC">EURC</option>
              <option value="PHP">PHP</option>
            </select>
            <p className="text-xs text-fg-muted">{t("token.helper")}</p>
          </div>

          <Input
            id="amount"
            label={t("amount.label")}
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            step={Math.pow(10, -decimals)}
            value={amount}
            onChange={(e) => handleAmountChange(e.target.value)}
            onBlur={(e) => handleAmountBlur(e.target.value)}
            disabled={mutation.isPending}
            aria-required="true"
            min="0"
            error={errors.amount || undefined}
            helperText={helperText ?? t("amount.decimalsHelper", { decimals })}
            className="tabular-nums"
          />

          {/* Memo (Optional) */}
          <div className="space-y-2">
            <label htmlFor="memo" className="block text-sm font-medium text-fg">
              {t("memo.label")}{" "}
              <span className="font-normal text-fg-muted">{t("memo.optional")}</span>
            </label>
            <textarea
              id="memo"
              placeholder={t("memo.placeholder")}
              value={memo}
              onChange={(e) => handleMemoChange(e.target.value)}
              disabled={mutation.isPending}
              maxLength={28}
              rows={2}
              className={`w-full resize-none rounded-lg border bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring ${
                errors.memo ? "border-danger" : "border-line"
              }`}
            />
            {errors.memo && (
              <div className="flex items-start gap-2 text-sm text-danger">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <span>{errors.memo}</span>
              </div>
            )}
            <p className="text-xs text-fg-muted">{t("memo.counter", { count: memo.length })}</p>
          </div>

          <p className="flex items-start gap-2 border-t border-line pt-4 text-xs text-fg-muted">
            <AlertCircle className="mt-px h-4 w-4 shrink-0 text-warning" strokeWidth={1.5} />
            {t("warning.summary")}
          </p>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <Button
              onClick={handleReviewTransaction}
              disabled={mutation.isPending || !recipientAddress || !amount || !!precisionError}
              className="flex-1"
            >
              {mutation.isPending ? (
                <div role="status" className="flex items-center">
                  <Loader className="h-4 w-4 mr-2 animate-spin" />
                  {t("processing")}
                </div>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  {t("reviewAndSend")}
                </>
              )}
            </Button>
          </div>
        </section>
      </div>

      <TransactionPreviewModal
        isOpen={txPreview.isOpen}
        onClose={txPreview.close}
        onConfirm={txPreview.confirm}
        data={txPreview.data || { operations: [], balanceChanges: [], network: "Stellar Testnet" }}
        isLoading={mutation.isPending}
      />
    </>
  );
}
