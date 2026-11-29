"use client";

import { Skeleton, SkeletonRow } from "../ui/Skeleton";

export function TransactionsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-5 w-16" />
      </div>

      <div className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="divide-y divide-line">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function TransactionDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-surface p-6">
        <Skeleton className="h-7 w-32 mb-4" />

        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>

      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
  );
}
