"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Wallet } from "lucide-react";
import { buildRepaymentTx, submitLoanTransaction, useLoan } from "../../../../hooks/useApi";
import { useWallet } from "../../../../components/providers/WalletProvider";
import { formatCurrency } from "../../../../utils/formatLocale";
import { Button } from "../../../../components/ui/Button";
import { ConnectWalletButton } from "../../../../components/ui/ConnectWalletButton";
import {
  TransactionStatusTracker,
  type TransactionStatusState,
} from "../../../../components/ui/TransactionStatusTracker";
import {
  mapTransactionError,
  type TransactionErrorDetails,
} from "../../../../utils/transactionErrors";
import {
  selectIsWalletConnected,
  selectWalletAddress,
  useWalletStore,
} from "../../../../stores/useWalletStore";
import { useContractToast } from "../../../../hooks/useContractToast";
import { TransactionPreviewModal } from "../../../../components/transaction/TransactionPreviewModal";
import { useTransactionPreview } from "../../../../hooks/useTransactionPreview";
import {
  getPrecisionError,
  sanitizeAmountInput,
  formatAmountOnBlur,
  getAssetDecimals,
} from "../../../../utils/amount";

export default function RepayLoanPage() {
  const t = useTranslations("RepayLoan");
  const params = useParams<{ loanId: string }>();
  const loanId = params?.loanId ?? "unknown";
  const router = useRouter();
  const locale = useLocale();
  const { signTransaction } = useWallet();
  const { data: loan } = useLoan(params?.loanId);

  const walletAddress = useWalletStore(selectWalletAddress);
  const isWalletConnected = useWalletStore(selectIsWalletConnected);
  const toast = useContractToast();
  const txPreview = useTransactionPreview();

  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [trackerState, setTrackerState] = useState<TransactionStatusState>("idle");
  const [trackerTitle, setTrackerTitle] = useState(() => t("tracker.idleTitle"));
  const [trackerMessage, setTrackerMessage] = useState("");
  const [trackerGuidance, setTrackerGuidance] = useState<string | undefined>(undefined);
  const [trackerTxHash, setTrackerTxHash] = useState<string | null>(null);
  const [, setLastError] = useState<TransactionErrorDetails | null>(null);

  const amountNumber = useMemo(() => Number(amount || "0"), [amount]);
  const decimals = getAssetDecimals("USDC");
  const precisionError = getPrecisionError(amount, "USDC");
  const owed = loan?.totalOwed;
  const exceedsOwed = owed !== undefined && amountNumber > owed;
  const amountError =
    precisionError ??
    (exceedsOwed ? t("exceedsOwed", { amount: formatCurrency(owed, locale) }) : null);

  const cancelFlow = () => {
    setTrackerState("cancelled");
    setTrackerTitle(t("tracker.cancelledTitle"));
    setTrackerMessage(t("tracker.cancelledMessage"));
    setTrackerGuidance(t("tracker.cancelledGuidance"));
    setIsSubmitting(false);
  };

  const handleRepayClick = async (event: FormEvent) => {
    event.preventDefault();
    if (!isWalletConnected || !walletAddress) {
      toast.error(t("toast.walletTitle"), t("toast.walletMessage"));
      return;
    }
    if (!amount || Number.isNaN(amountNumber) || amountNumber <= 0) {
      toast.error(t("toast.amountTitle"), t("toast.amountMessage"));
      return;
    }
    if (precisionError) {
      toast.error(t("toast.precisionTitle"), precisionError);
      return;
    }
    if (exceedsOwed) {
      toast.error(t("toast.amountTitle"), amountError ?? undefined);
      return;
    }

    try {
      setIsSubmitting(true);

      const contractId = process.env.NEXT_PUBLIC_LOAN_MANAGER_CONTRACT_ID;

      // Built by the backend, which checks that this wallet owns the loan.
      // The API takes whole USDC with up to 7 decimals (checked above).
      const { unsignedTxXdr: xdr } = await buildRepaymentTx(loanId, amountNumber, walletAddress);

      txPreview.show(
        {
          operations: [
            {
              type: t("preview.operation"),
              description: t("preview.description", { amount: amountNumber, id: loanId }),
              amount: amountNumber.toString(),
              token: "USDC", // Assuming USDC for now
            },
          ],
          balanceChanges: [
            {
              token: "USDC",
              change: `-${amountNumber}`,
              isPositive: false,
            },
          ],
          network: "Stellar Testnet",
          contractAddress: contractId,
        },
        async () => {
          await executeRepayment(xdr);
        },
      );
    } catch (error) {
      const mapped = mapTransactionError(error);
      setLastError(mapped);
      toast.error(mapped.title, mapped.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const executeRepayment = async (unsignedXdr: string) => {
    let toastId: string | number | null = null;
    try {
      setTrackerState("signing");
      setTrackerTitle(t("tracker.signingTitle"));
      setTrackerMessage(t("tracker.signingMessage"));

      // Signs on the wallet's current network; throws if the user rejects.
      const signedTxXdr = await signTransaction(unsignedXdr);

      setTrackerState("submitting");
      setTrackerTitle(t("tracker.submittingTitle"));
      setTrackerMessage(t("tracker.submittingMessage"));
      toastId = toast.showPending(t("toast.pending"));

      const result = await submitLoanTransaction(signedTxXdr);

      if (result.status === "SUCCESS") {
        setTrackerTxHash(result.txHash);
        setTrackerState("success");
        setTrackerTitle(t("tracker.successTitle"));
        setTrackerMessage(t("tracker.successMessage"));

        toast.showSuccess(toastId!, {
          successMessage: t("toast.success"),
          txHash: result.txHash,
        });

        // Invalidate cache (simulated by a short delay before refresh)
        setTimeout(() => {
          router.refresh();
        }, 2000);
      } else {
        throw new Error("Transaction failed");
      }
    } catch (error) {
      const mapped = mapTransactionError(error);
      setLastError(mapped);
      setTrackerState(mapped.cancelledByUser ? "cancelled" : "error");
      setTrackerTitle(mapped.title);
      setTrackerMessage(mapped.message);

      if (toastId) {
        toast.showError(toastId, {
          errorMessage: mapped.title,
        });
      } else {
        toast.error(mapped.title, mapped.message);
      }
    }
  };

  return (
    <section className="mx-auto max-w-xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title", { id: loanId })}</h1>
      </header>

      <form
        onSubmit={handleRepayClick}
        className="space-y-5 rounded-2xl border border-line bg-surface p-6"
      >
        <WalletConnectionIndicator isConnected={isWalletConnected} address={walletAddress} />

        <div>
          <label htmlFor="repayment-amount" className="text-sm font-medium text-fg">
            {t("amountLabel")}
          </label>
          <input
            id="repayment-amount"
            type="text"
            inputMode="decimal"
            step={Math.pow(10, -decimals)}
            value={amount}
            onChange={(event) => setAmount(sanitizeAmountInput(event.target.value))}
            onBlur={(event) => {
              const formatted = formatAmountOnBlur(event.target.value, "USDC");
              if (formatted && formatted !== event.target.value) {
                setAmount(formatted);
              }
            }}
            placeholder="0.00"
            aria-invalid={amountError ? true : undefined}
            aria-describedby="repayment-amount-help"
            className={`mt-2 w-full rounded-lg border bg-surface px-3 py-2.5 text-lg tabular-nums text-fg outline-none transition-colors placeholder:text-fg-muted focus:border-line-strong ${
              amountError ? "border-danger" : "border-line"
            }`}
          />
          <div id="repayment-amount-help" className="mt-2 space-y-1 text-xs">
            {amountError && <p className="text-danger">{amountError}</p>}
            {owed !== undefined ? (
              <p className="text-fg-muted">{t("owed", { amount: formatCurrency(owed, locale) })}</p>
            ) : (
              !amountError && <p className="text-fg-muted">{t("decimalsHelper", { decimals })}</p>
            )}
          </div>
        </div>

        <Button
          type="submit"
          className="w-full"
          isLoading={isSubmitting}
          disabled={!!amountError || !isWalletConnected}
        >
          {t("submit")}
        </Button>
      </form>

      <TransactionStatusTracker
        state={trackerState}
        title={trackerTitle}
        message={trackerMessage}
        guidance={trackerGuidance}
        txHash={trackerTxHash}
        onCancel={
          trackerState === "signing" || trackerState === "submitting" ? cancelFlow : undefined
        }
        disabled={isSubmitting}
      />

      {txPreview.data && (
        <TransactionPreviewModal
          isOpen={txPreview.isOpen}
          onClose={txPreview.close}
          onConfirm={txPreview.confirm}
          data={txPreview.data}
          isLoading={txPreview.isLoading}
        />
      )}
    </section>
  );
}

/**
 * Shows which wallet signs the repayment, or a connect prompt when none is
 * connected, so the blocker shows before the user presses submit.
 */
function WalletConnectionIndicator({
  isConnected,
  address,
}: {
  isConnected: boolean;
  address: string | null;
}) {
  const t = useTranslations("RepayLoan.wallet");

  if (isConnected && address) {
    return (
      <p role="status" className="text-sm text-fg-muted">
        {t("payingFrom")}{" "}
        <span className="font-mono text-xs text-fg" title={address}>
          {address.slice(0, 6)}…{address.slice(-4)}
        </span>
      </p>
    );
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3">
        <Wallet className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-fg">{t("disconnectedTitle")}</p>
          <p className="text-xs text-fg-muted">{t("disconnectedDescription")}</p>
        </div>
      </div>
      <ConnectWalletButton
        variant="outline"
        size="sm"
        className="shrink-0 self-start sm:self-auto"
      />
    </div>
  );
}
