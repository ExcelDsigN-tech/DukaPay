"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { WizardSkeleton } from "../../../components/skeletons/WizardSkeleton";
import { useCreditScore, useMinimumScore } from "../../../hooks/useApi";
import { useToastStore } from "../../../stores/useToastStore";
import { useLocale } from "next-intl";
import { formatNumber } from "../../../utils/formatLocale";
import {
  useWalletStore,
  selectWalletAddress,
  selectIsWalletConnected,
} from "../../../stores/useWalletStore";

const LoanApplicationWizard = dynamic(
  () =>
    import("../../../components/loan-wizard/LoanApplicationWizard").then(
      (m) => m.LoanApplicationWizard,
    ),
  { ssr: false, loading: () => <WizardSkeleton /> },
);

// Score band thresholds
const EXCELLENT_SCORE_THRESHOLD = 750;
const GOOD_SCORE_THRESHOLD = 670;
const FAIR_SCORE_THRESHOLD = 580;
const MINIMUM_ELIGIBLE_SCORE_THRESHOLD = 500;

// Maximum loan amounts per score band
const EXCELLENT_SCORE_MAX_LOAN = 50_000;
const GOOD_SCORE_MAX_LOAN = 25_000;
const FAIR_SCORE_MAX_LOAN = 10_000;
const MINIMUM_SCORE_MAX_LOAN = 5_000;

// Warning range
const NEAR_MINIMUM_SCORE_DELTA = 40;

function getScoreBandMax(score: number): number {
  if (score >= EXCELLENT_SCORE_THRESHOLD) {
    return EXCELLENT_SCORE_MAX_LOAN;
  }

  if (score >= GOOD_SCORE_THRESHOLD) {
    return GOOD_SCORE_MAX_LOAN;
  }

  if (score >= FAIR_SCORE_THRESHOLD) {
    return FAIR_SCORE_MAX_LOAN;
  }

  if (score >= MINIMUM_ELIGIBLE_SCORE_THRESHOLD) {
    return MINIMUM_SCORE_MAX_LOAN;
  }

  return 0;
}

export default function RequestLoanPage() {
  const locale = useLocale();
  const borrowerAddress = useWalletStore(selectWalletAddress);
  const isWalletConnected = useWalletStore(selectIsWalletConnected);
  const [successLoanId, setSuccessLoanId] = useState<string | null>(null);
  const addToast = useToastStore((state) => state.addToast);
  const scoreErrorToastRef = useRef<string | null>(null);
  const configErrorToastRef = useRef<string | null>(null);

  const {
    data: minScoreConfig,
    isLoading: isLoadingConfig,
    error: configError,
  } = useMinimumScore({
    enabled: isWalletConnected,
  });
  const {
    data: creditScore,
    isLoading: isLoadingScore,
    error: scoreError,
  } = useCreditScore(borrowerAddress ?? undefined, {
    enabled: isWalletConnected && !!borrowerAddress,
  });

  useEffect(() => {
    if (scoreError && scoreError.message !== scoreErrorToastRef.current) {
      scoreErrorToastRef.current = scoreError.message;
      addToast({
        type: "error",
        title: "Could not load your credit score",
        description: scoreError.message,
      });
    }
  }, [scoreError, addToast]);

  useEffect(() => {
    if (configError && configError.message !== configErrorToastRef.current) {
      configErrorToastRef.current = configError.message;
      addToast({
        type: "error",
        title: "Could not load loan eligibility config",
        description: configError.message,
      });
    }
  }, [configError, addToast]);

  const minimumScore = minScoreConfig?.minScore ?? 500;
  const resolvedCreditScore = creditScore ?? 0;
  const maxAmount = Math.min(
    getScoreBandMax(resolvedCreditScore),
    minScoreConfig?.maxAmount ?? Number.POSITIVE_INFINITY,
  );
  const scoreDelta = resolvedCreditScore - minimumScore;
  const isCloseToMinimum = scoreDelta >= 0 && scoreDelta <= NEAR_MINIMUM_SCORE_DELTA;
  const isIneligible = isWalletConnected && !isLoadingConfig && !isLoadingScore && scoreDelta < 0;
  const isCheckingEligibility =
    isWalletConnected && (isLoadingConfig || (isLoadingScore && !!borrowerAddress));

  // The rate comes from the loan config; without it the wizard can't quote terms.
  const interestRatePercent = minScoreConfig?.interestRatePercent;
  const hasEligibilityError = Boolean(
    configError || scoreError || (!isLoadingConfig && interestRatePercent === undefined),
  );

  const panel = "rounded-2xl border border-line bg-surface";

  if (successLoanId) {
    return (
      <section className={`${panel} mx-auto max-w-2xl space-y-3 p-8 text-center`}>
        <CheckCircle2 className="mx-auto h-8 w-8 text-ok" aria-hidden="true" />
        <h1 className="font-display text-2xl font-medium text-fg">Loan request submitted</h1>
        <p className="break-all font-mono text-xs text-fg-muted">Transaction: {successLoanId}</p>
        <p className="text-sm text-fg-muted">
          It shows on your loans page as pending until a lender approves it.
        </p>
        <div className="flex justify-center gap-3 pt-3">
          <Link href={`/${locale}/loans`}>
            <Button variant="outline">View loans</Button>
          </Link>
          <Button onClick={() => setSuccessLoanId(null)}>Request another</Button>
        </div>
      </section>
    );
  }

  const message = (title: string, body?: string) => (
    <section className={`${panel} p-6`}>
      <p className="text-sm text-fg">{title}</p>
      {body && <p className="mt-1 text-sm text-fg-muted">{body}</p>}
    </section>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-medium text-fg">Request a loan</h1>
        {isWalletConnected && !isCheckingEligibility && !hasEligibilityError && (
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
            {[
              ["Your score", String(resolvedCreditScore)],
              ["Minimum score", String(minimumScore)],
              ["Up to", isIneligible ? "Not eligible" : `$${formatNumber(maxAmount, locale)}`],
              ["APR", `${interestRatePercent}%`],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs text-fg-muted">{label}</p>
                <p className="mt-0.5 text-sm font-medium tabular-nums text-fg">{value}</p>
              </div>
            ))}
          </div>
        )}
      </header>

      {!isWalletConnected ? (
        message("Connect your wallet to request a loan.")
      ) : isCheckingEligibility ? (
        message("Checking eligibility…", "Loading your score and the loan requirements.")
      ) : hasEligibilityError ? (
        message(
          "Could not check eligibility.",
          "Refresh and try again. If it keeps failing, reconnect your wallet.",
        )
      ) : isIneligible ? (
        message(
          `Your score (${resolvedCreditScore}) is below the minimum of ${minimumScore}.`,
          "Repaying on time raises your score. You can request a loan once it reaches the minimum.",
        )
      ) : (
        <div className="space-y-4">
          {isCloseToMinimum && (
            <p className="flex items-start gap-2 text-sm text-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Your score is close to the minimum of {minimumScore}. If it drops below, new requests
              will be refused.
            </p>
          )}

          <Suspense fallback={<WizardSkeleton />}>
            <LoanApplicationWizard
              borrowerAddress={borrowerAddress!}
              creditScore={resolvedCreditScore}
              maxAmount={maxAmount}
              interestRatePercent={interestRatePercent!}
              onSuccess={setSuccessLoanId}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}
