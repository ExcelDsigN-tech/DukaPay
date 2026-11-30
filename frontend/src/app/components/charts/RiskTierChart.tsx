"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

export interface RiskTierDataPoint {
  tier: string;
  count: number;
  color: string;
}

interface RiskTierChartProps {
  data: RiskTierDataPoint[];
  className?: string;
}

export function RiskTierChart({ data, className }: RiskTierChartProps) {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <section className={`rounded-2xl border border-line bg-surface p-6 ${className ?? ""}`.trim()}>
      <h2 className="text-sm font-medium text-fg">Active loans by risk</h2>
      <p className="mt-1 text-xs text-fg-muted">
        {total} active loan{total !== 1 ? "s" : ""}, grouped by interest rate
      </p>

      <div className="mt-6 text-xs text-fg-muted">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} className="stroke-line" />
            <XAxis
              dataKey="tier"
              tick={{ fill: "currentColor" }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              allowDecimals={false}
              className="font-mono"
              tick={{ fill: "currentColor" }}
              tickLine={false}
              axisLine={false}
              width={32}
            />
            <Tooltip
              cursor={{ className: "fill-subtle" }}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Recharts Tooltip callback type
              content={({ active, payload }: any) => {
                if (active && payload && payload.length) {
                  const d = (payload[0] as unknown as { payload: RiskTierDataPoint }).payload;
                  const pct = total > 0 ? ((d.count / total) * 100).toFixed(1) : "0.0";
                  return (
                    <div className="rounded-lg border border-line bg-surface p-3 text-xs shadow-sm">
                      <p className="font-medium text-fg">{d.tier} risk</p>
                      <p className="mt-1 tabular-nums text-fg-muted">
                        {d.count} loan{d.count !== 1 ? "s" : ""} ({pct}%)
                      </p>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Loans" isAnimationActive={false}>
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
