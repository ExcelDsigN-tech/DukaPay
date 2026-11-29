"use client";

import type { ElementType, ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/app/utils/cn";

interface EmptyStateProps {
  icon: ElementType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  actionIcon?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  actionIcon,
  className,
}: EmptyStateProps) {
  const actionClasses =
    "mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle";

  return (
    <div className={cn("px-6 py-10 text-center", className)}>
      <Icon className="mx-auto h-6 w-6 text-fg-muted" aria-hidden="true" />
      <p className="mt-4 text-sm font-medium text-fg">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">{description}</p>
      {actionLabel && actionHref ? (
        <Link href={actionHref} className={actionClasses}>
          {actionLabel}
          {actionIcon ?? <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
        </Link>
      ) : null}
      {actionLabel && onAction ? (
        <button type="button" onClick={onAction} className={actionClasses}>
          {actionLabel}
          {actionIcon ?? <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      ) : null}
    </div>
  );
}
