"use client";

import { useLocale } from "next-intl";
import { CalendarDays } from "lucide-react";
import type { LoanAmortization, LoanAmortizationScheduleRow } from "../../hooks/useApi";
import { EmptyState } from "../ui/EmptyState";
import { formatCurrency, formatDateObj } from "../../utils/formatLocale";

interface RepaymentRow {
  period: number;
  dueDate: string;
  principal: number;
  interest: number;
  total: number;
  balance: number;
}

function mapScheduleRows(rows: LoanAmortizationScheduleRow[], locale: string): RepaymentRow[] {
  return rows.map((row, index) => ({
    period: index + 1,
    dueDate: formatDateObj(new Date(row.date), locale),
    principal: row.principalPortion,
    interest: row.interestPortion,
    total: row.totalDue,
    balance: row.runningBalance,
  }));
}

interface RepaymentScheduleTableProps {
  amortization: LoanAmortization;
  title?: string;
  description?: string;
  compact?: boolean;
  showSummaryCards?: boolean;
}

export function RepaymentScheduleTable({
  amortization,
  title = "Repayment schedule",
  description = "How each payment splits between principal and interest.",
  compact = false,
  showSummaryCards = true,
}: RepaymentScheduleTableProps) {
  const locale = useLocale();
  const schedule = mapScheduleRows(amortization.schedule, locale);
  const th = "px-4 py-2.5 text-xs font-normal text-fg-muted";

  return (
    <section className={compact ? "space-y-3" : "space-y-4"}>
      <div>
        <h2 className="text-sm font-medium text-fg">{title}</h2>
        <p className="mt-1 text-sm text-fg-muted">{description}</p>
      </div>

      {showSummaryCards && (
        <dl className="grid grid-cols-3 gap-6 text-sm">
          {[
            ["Principal", amortization.principal],
            ["Interest", amortization.totalInterest],
            ["Total cost", amortization.totalDue],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="mt-1 font-medium tabular-nums text-fg">
                {formatCurrency(value as number, locale)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {schedule.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No repayment schedule available"
          description="Generate or load a loan preview to see installment dates and balances."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line">
                <th className={`${th} text-left`}>Period</th>
                <th className={`${th} text-left`}>Due date</th>
                <th className={`${th} text-right`}>Principal</th>
                <th className={`${th} text-right`}>Interest</th>
                <th className={`${th} text-right`}>Total</th>
                <th className={`${th} text-right`}>Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {schedule.map((row) => (
                <tr key={row.period}>
                  <td className="px-4 py-3 text-fg-muted">{row.period}</td>
                  <td className="px-4 py-3 text-fg">{row.dueDate}</td>
                  <td className="px-4 py-3 text-right text-fg">
                    {formatCurrency(row.principal, locale)}
                  </td>
                  <td className="px-4 py-3 text-right text-fg">
                    {formatCurrency(row.interest, locale)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-fg">
                    {formatCurrency(row.total, locale)}
                  </td>
                  <td className="px-4 py-3 text-right text-fg-muted">
                    {formatCurrency(row.balance, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line">
                <td colSpan={4} className="px-4 py-3 text-right text-fg-muted">
                  Total cost of loan
                </td>
                <td className="px-4 py-3 text-right font-medium text-fg">
                  {formatCurrency(amortization.totalDue, locale)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
