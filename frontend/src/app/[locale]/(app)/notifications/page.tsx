"use client";

import React, { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Bell, Check, CheckCheck, Clock, TrendingUp } from "lucide-react";
import {
  useMarkNotificationsRead,
  useNotifications,
  type AppNotification,
  type NotificationType,
} from "../../../hooks/useApi";
import { PaginationControls } from "../../../components/ui/PaginationControls";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDateTime } from "../../../utils/formatLocale";

const PAGE_SIZE = 10;

const NOTIFICATION_TYPES: Array<NotificationType | "all"> = [
  "all",
  "loan_approved",
  "repayment_due",
  "repayment_confirmed",
  "loan_defaulted",
  "score_changed",
  "cash_pickup_ready",
  "cash_pickup_redeemed",
];

function notificationIcon(type: NotificationType) {
  switch (type) {
    case "loan_approved":
      return Check;
    case "repayment_confirmed":
    case "cash_pickup_ready":
    case "cash_pickup_redeemed":
      return CheckCheck;
    case "repayment_due":
      return Clock;
    case "loan_defaulted":
      return AlertTriangle;
    case "score_changed":
      return TrendingUp;
    default:
      return Bell;
  }
}

function formatDate(iso: string, locale: string) {
  return formatDateTime(iso, locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function parseType(value: string | null): NotificationType | "all" {
  return NOTIFICATION_TYPES.includes(value as NotificationType)
    ? (value as NotificationType)
    : "all";
}

function NotificationRow({
  notification,
  onMarkRead,
  unreadLabel,
  markReadLabel,
  locale,
}: {
  notification: AppNotification;
  onMarkRead: (id: number) => void;
  unreadLabel: string;
  markReadLabel: string;
  locale: string;
}) {
  const icon = notificationIcon(notification.type);

  return (
    <li className="flex gap-4 px-6 py-4">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-fg-muted">
        {React.createElement(icon, { className: "h-4 w-4", "aria-hidden": true })}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {!notification.read && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-support" aria-hidden="true" />
          )}
          <h2 className={`text-sm text-fg ${notification.read ? "" : "font-medium"}`}>
            {notification.title}
          </h2>
          {!notification.read && <span className="sr-only">{unreadLabel}</span>}
        </div>
        <p className="mt-1 text-sm text-fg-muted">{notification.message}</p>
        <p className="mt-1 text-xs text-fg-muted">{formatDate(notification.createdAt, locale)}</p>
      </div>
      {!notification.read && (
        <button
          type="button"
          onClick={() => onMarkRead(notification.id)}
          className="h-8 shrink-0 self-start rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          {markReadLabel}
        </button>
      )}
    </li>
  );
}

export default function NotificationsPage() {
  const t = useTranslations("Notifications");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const markRead = useMarkNotificationsRead();

  const activeType = parseType(searchParams.get("type"));
  const unreadOnly = searchParams.get("unread") === "true";
  const currentPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const { data, isLoading, isError } = useNotifications({
    limit: 100,
    type: activeType,
    unread: unreadOnly,
  });

  const notifications = useMemo(() => data?.notifications ?? [], [data?.notifications]);
  const filteredNotifications = useMemo(() => {
    return notifications.filter((notification) => {
      const matchesType = activeType === "all" || notification.type === activeType;
      const matchesUnread = !unreadOnly || !notification.read;
      return matchesType && matchesUnread;
    });
  }, [activeType, notifications, unreadOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / PAGE_SIZE));
  const page = Math.min(currentPage, totalPages);
  const visibleNotifications = filteredNotifications.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (!value) next.delete(key);
      else next.set(key, value);
    });
    router.push(`${pathname}?${next.toString()}`);
  };

  const chip = (active: boolean) =>
    `h-8 rounded-lg border px-3 text-sm transition-colors ${
      active ? "border-fg font-medium text-fg" : "border-line text-fg-muted hover:text-fg"
    }`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
          <p className="mt-1 text-sm text-fg-muted">{t("description")}</p>
        </div>
        {data?.unreadCount ? (
          <button
            type="button"
            onClick={() =>
              markRead.mutate(
                notifications
                  .filter((notification) => !notification.read)
                  .map((notification) => notification.id),
              )
            }
            disabled={markRead.isPending}
            className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle disabled:opacity-60"
          >
            {t("markAllVisibleRead")}
          </button>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {NOTIFICATION_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            aria-pressed={activeType === type}
            onClick={() => updateParams({ type: type === "all" ? null : type, page: "1" })}
            className={chip(activeType === type)}
          >
            {
              {
                all: t("types.all"),
                loan_approved: t("types.loan_approved"),
                repayment_due: t("types.repayment_due"),
                repayment_confirmed: t("types.repayment_confirmed"),
                loan_defaulted: t("types.loan_defaulted"),
                score_changed: t("types.score_changed"),
                cash_pickup_ready: t("types.cash_pickup_ready"),
                cash_pickup_redeemed: t("types.cash_pickup_redeemed"),
              }[type]
            }
          </button>
        ))}
        <label className="ml-auto inline-flex items-center gap-2 text-sm text-fg-muted">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(event) =>
              updateParams({ unread: event.target.checked ? "true" : null, page: "1" })
            }
            className="h-4 w-4 rounded border-line accent-[var(--color-primary)]"
          />
          {t("filters.unreadOnly")}
        </label>
      </div>

      <section className="rounded-2xl border border-line bg-surface">
        {isLoading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="h-12 animate-pulse rounded bg-subtle" />
            ))}
          </div>
        ) : isError ? (
          <p className="p-6 text-sm text-danger">{t("error")}</p>
        ) : visibleNotifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={t("empty.title")}
            description={t("empty.description")}
            actionLabel={t("empty.action")}
            actionHref={`/${locale}`}
          />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {visibleNotifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onMarkRead={(id) => markRead.mutate([id])}
                  unreadLabel={t("unread")}
                  markReadLabel={t("markRead")}
                  locale={locale}
                />
              ))}
            </ul>
            <PaginationControls
              currentPage={page}
              totalPages={totalPages}
              hasPrevious={page > 1}
              hasNext={page < totalPages}
              onPageChange={(nextPage) => updateParams({ page: String(nextPage) })}
              onPrevious={() => updateParams({ page: String(Math.max(1, page - 1)) })}
              onNext={() => updateParams({ page: String(Math.min(totalPages, page + 1)) })}
              summary={t("pagination.summary", {
                count: visibleNotifications.length,
                total: filteredNotifications.length,
                page,
              })}
              className="px-6 pb-4"
            />
          </>
        )}
      </section>
    </div>
  );
}
