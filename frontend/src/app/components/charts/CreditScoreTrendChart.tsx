"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export interface CreditScoreDataPoint {
  /** The on-chain history records the ledger of each change, not a time. */
  date: string;
  score: number;
  event?: string;
}

interface CreditScoreTrendChartProps {
  data: CreditScoreDataPoint[];
  className?: string;
}

export function CreditScoreTrendChart({ data, className }: CreditScoreTrendChartProps) {
  const firstScore = data[0]?.score ?? 0;
  const lastScore = data[data.length - 1]?.score ?? 0;
  const change = lastScore - firstScore;

  return (
    <section className={`rounded-2xl border border-line bg-surface p-6 ${className ?? ""}`.trim()}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium text-fg">Credit score</h2>
          <p className="mt-1 text-xs text-fg-muted">
            {data.length} change{data.length === 1 ? "" : "s"} recorded on chain
          </p>
        </div>
        <dl className="flex gap-8">
          <div>
            <dt className="text-xs text-fg-muted">Now</dt>
            <dd className="mt-1 text-xl font-medium tabular-nums text-fg">{lastScore}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-muted">Change</dt>
            <dd
              className={`mt-1 text-xl font-medium tabular-nums ${
                change > 0 ? "text-ok" : change < 0 ? "text-danger" : "text-fg"
              }`}
            >
              {change > 0 ? "+" : ""}
              {change}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 text-xs text-fg-muted">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} className="stroke-line" />
            <XAxis dataKey="date" hide />
            <YAxis
              domain={[300, 850]}
              ticks={[300, 500, 700, 850]}
              className="font-mono"
              tick={{ fill: "currentColor" }}
              tickLine={false}
              axisLine={false}
              width={40}
            />
            <Tooltip
              cursor={{ className: "stroke-line-strong" }}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Recharts Tooltip callback type
              content={({ active, payload }: any) => {
                if (active && payload && payload.length) {
                  const item = (payload[0] as unknown as { payload: CreditScoreDataPoint }).payload;
                  return (
                    <div className="rounded-lg border border-line bg-surface p-3 text-xs shadow-sm">
                      <p className="font-medium tabular-nums text-fg">Score {item.score}</p>
                      {item.event && <p className="mt-1 text-fg-muted">{item.event}</p>}
                      <p className="mt-1 font-mono text-fg-muted">Ledger {item.date}</p>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="currentColor"
              strokeWidth={2}
              dot={{ r: 3, fill: "currentColor", strokeWidth: 0 }}
              activeDot={{ r: 4 }}
              name="Score"
              className="text-support"
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
