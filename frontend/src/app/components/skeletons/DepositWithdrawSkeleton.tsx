"use client";

import { Skeleton } from "../ui/Skeleton";

export function DepositWithdrawSkeleton() {
  return (
    <div className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <Skeleton className="h-6 w-32" />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-line p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-full" />
        </div>

        <div className="space-y-3 rounded-2xl border border-line p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}
