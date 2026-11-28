"use client";

import { AlertTriangle, ShieldCheck } from "lucide-react";
import { useLocale } from "next-intl";
import { formatCurrency } from "../../utils/formatLocale";

export interface LoanHealthData {
  collateralLocked?: number;
  totalOwed: number;
  collateralRatio?: number;
  healthFactor?: number;
  liquidationThreshold?: number;
  healthSource?: "contract" | "backend";
}

interface LoanHealthLabels {
  title: string;
  loading: string;
  unavailableTitle: string;
  unavailableDescription: string;
  collateral: string;
  totalDebt: string;
  threshold: string;
  sourceContract: string;
  sourceBackend: string;
  sourceDerived: string;
  cta: string;
  states: {
    healthy: string;
    watch: string;
    atRisk: string;
  };
  descriptions: {
    healthy: string;
    watch: string;
    atRisk: string;
  };
}

interface LoanHealthProps {
  loan?: LoanHealthData;
  isLoading?: boolean;
  isError?: boolean;
  topUpHref: string;
  labels: LoanHealthLabels;
}

const DEFAULT_LIQUIDATION_THRESHOLD = 1.25;
const SAFETY_MARGIN = 0.15;

function normalizeRatio(value: number | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }

  return value > 10 ? value / 100 : value;
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export function LoanHealth({ loan, isLoading, isError, topUpHref, labels }: LoanHealthProps) {
  const locale = useLocale();
  if (isLoading) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="h-4 w-32 animate-pulse rounded bg-subtle" />
        <div className="mt-4 h-1.5 w-full animate-pulse rounded-full bg-subtle" />
        <p className="mt-3 text-sm text-fg-muted">{labels.loading}</p>
      </section>
    );
  }

  const collateral = loan?.collateralLocked ?? 0;
  const totalDebt = loan?.totalOwed ?? 0;
  const backendRatio = normalizeRatio(loan?.collateralRatio);
  const backendHealthFactor = normalizeRatio(loan?.healthFactor);
  const derivedRatio = collateral > 0 && totalDebt > 0 ? collateral / totalDebt : null;
  const ratio = backendHealthFactor ?? backendRatio ?? derivedRatio;
  const threshold = normalizeRatio(loan?.liquidationThreshold) ?? DEFAULT_LIQUIDATION_THRESHOLD;

  if (isError || !ratio || totalDebt <= 0) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-sm font-medium text-fg">{labels.title}</h2>
        <p className="mt-2 text-sm text-fg">{labels.unavailableTitle}</p>
        <p className="mt-1 text-sm text-fg-muted">{labels.unavailableDescription}</p>
      </section>
    );
  }

  const dangerLine = threshold + SAFETY_MARGIN;
  const state = ratio <= threshold ? "atRisk" : ratio <= dangerLine ? "watch" : "healthy";
  const tone = state === "atRisk" ? "text-danger" : state === "watch" ? "text-warning" : "text-ok";
  const barTone = state === "atRisk" ? "bg-danger" : state === "watch" ? "bg-warning" : "bg-ok";
  const source =
    loan?.healthSource === "contract"
      ? labels.sourceContract
      : loan?.healthSource === "backend" || backendRatio || backendHealthFactor
        ? labels.sourceBackend
        : labels.sourceDerived;
  const barWidth = `${Math.min(100, Math.max(6, (ratio / (threshold + 0.5)) * 100))}%`;

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-fg">{labels.title}</h2>
          <p className="mt-1 text-xs text-fg-muted">{source}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone}`}>
          {state === "healthy" ? (
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {labels.states[state]}
        </span>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between text-xs tabular-nums text-fg-muted">
          <span>{formatPercent(ratio)}</span>
          <span>
            {labels.threshold}: {formatPercent(threshold)}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle">
          <div className={`h-full rounded-full ${barTone}`} style={{ width: barWidth }} />
        </div>
      </div>

      <p className="mt-4 text-sm text-fg-muted">{labels.descriptions[state]}</p>

      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-xs text-fg-muted">{labels.collateral}</dt>
          <dd className="mt-1 font-medium tabular-nums text-fg">
            {formatCurrency(collateral, locale)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">{labels.totalDebt}</dt>
          <dd className="mt-1 font-medium tabular-nums text-fg">
            {formatCurrency(totalDebt, locale)}
          </dd>
        </div>
      </dl>

      {state !== "healthy" ? (
        <a
          href={topUpHref}
          className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-lg border border-line text-sm font-medium text-fg transition-colors hover:bg-subtle"
        >
          {labels.cta}
        </a>
      ) : null}
    </section>
  );
}
