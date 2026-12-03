"use client";

import { useMemo } from "react";
import { ArrowUp, ArrowDown, RefreshCw, AlertCircle } from "lucide-react";

interface CreditScoreGaugeProps {
  score?: number | null;
  previousScore?: number;
  min?: number;
  max?: number;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
}

type ScoreBand = {
  label: string;
  /** Theme text colour; the arc strokes with currentColor. */
  tone: string;
  range: [number, number];
};

const BANDS: ScoreBand[] = [
  { label: "Poor", tone: "text-danger", range: [300, 579] },
  { label: "Fair", tone: "text-warning", range: [580, 669] },
  { label: "Good", tone: "text-primary", range: [670, 739] },
  { label: "Very good", tone: "text-primary", range: [740, 799] },
  { label: "Excellent", tone: "text-ok", range: [800, 850] },
];

function getBand(score: number): ScoreBand {
  return BANDS.find((b) => score >= b.range[0] && score <= b.range[1]) ?? BANDS[0];
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startAngle));
  const y1 = cy + r * Math.sin(rad(startAngle));
  const x2 = cx + r * Math.cos(rad(endAngle));
  const y2 = cy + r * Math.sin(rad(endAngle));
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function CreditScoreGauge({
  score,
  previousScore,
  min = 300,
  max = 850,
  isLoading = false,
  error = null,
  onRetry,
}: CreditScoreGaugeProps) {
  const numericScore = typeof score === "number" && Number.isFinite(score) ? score : null;

  const cx = 120;
  const cy = 120;
  const r = 100;
  const startAngle = -120;
  const endAngle = 120;
  const totalArc = endAngle - startAngle;

  const band = useMemo(
    () => (numericScore !== null ? getBand(numericScore) : BANDS[0]),
    [numericScore],
  );

  // Loading state
  if (isLoading) {
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="relative" role="status" aria-label="Loading credit score">
          <svg width="240" height="166" viewBox="0 12 240 166">
            <path
              d={describeArc(120, 120, 100, -120, 120)}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              strokeLinecap="round"
              className="animate-pulse text-subtle"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
            <RefreshCw className="h-6 w-6 animate-spin text-fg-muted" />
          </div>
        </div>
        <span className="text-sm font-medium text-fg-muted">Loading score</span>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="relative" role="alert" aria-label="Error loading credit score">
          <svg width="240" height="166" viewBox="0 12 240 166">
            <path
              d={describeArc(120, 120, 100, -120, 120)}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              strokeLinecap="round"
              className="text-subtle"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
            <AlertCircle className="h-6 w-6 text-danger" />
          </div>
        </div>
        <span className="text-sm font-medium text-danger">Could not load your score</span>
        <p className="max-w-xs text-center text-xs text-fg-muted">
          {error.message || "Unable to fetch your credit score"}
        </p>
        {onRetry && (
          <button
            onClick={onRetry}
            type="button"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    );
  }

  // New user with no score (score is 0 or below minimum)
  if (numericScore === null || numericScore === 0 || numericScore < min) {
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="relative" role="img" aria-label="No credit score yet">
          <svg width="240" height="166" viewBox="0 12 240 166">
            <path
              d={describeArc(120, 120, 100, -120, 120)}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              strokeLinecap="round"
              className="text-subtle"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
            <span className="font-display text-4xl font-medium text-fg-muted">--</span>
          </div>
        </div>
        <span className="text-sm font-medium text-fg-muted">No score yet</span>
        <p className="max-w-xs text-center text-xs text-fg-muted">
          Complete your first remittance or loan repayment to establish your credit score.
        </p>
      </div>
    );
  }

  const delta = previousScore != null ? numericScore! - previousScore : null;

  const clampedScore = Math.max(min, Math.min(max, numericScore!));
  const fraction = (clampedScore - min) / (max - min);
  const scoreAngle = startAngle + fraction * totalArc;

  // Active arc from start to current score
  const activePath = describeArc(cx, cy, r, startAngle, scoreAngle);

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative"
        role="img"
        aria-label={`Credit score: ${numericScore}, ${band.label}`}
      >
        <svg width="240" height="166" viewBox="0 12 240 166">
          <path
            d={describeArc(cx, cy, r, startAngle, endAngle)}
            fill="none"
            stroke="currentColor"
            strokeWidth="10"
            strokeLinecap="round"
            className="text-subtle"
          />
          <path
            d={activePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="10"
            strokeLinecap="round"
            className={band.tone}
          />
        </svg>

        {/* Center score display */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
          <span className="font-display text-4xl font-medium tabular-nums text-fg">
            {numericScore}
          </span>
        </div>
      </div>

      {/* Band label */}
      <span className={`text-sm font-medium ${band.tone}`}>{band.label}</span>

      {/* Trend indicator */}
      {delta !== null && delta !== 0 && (
        <div
          className={`flex items-center gap-1 text-xs font-medium ${
            delta > 0 ? "text-ok" : "text-danger"
          }`}
        >
          {delta > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
          <span>
            {delta > 0 ? "+" : ""}
            {delta} since last change
          </span>
        </div>
      )}

      {/* Tooltip / explanation */}
      <p className="max-w-xs text-center text-xs text-fg-muted">
        Scores run from {min} to {max}. Repaying on time raises yours.
      </p>
    </div>
  );
}
