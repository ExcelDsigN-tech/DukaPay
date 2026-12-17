"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Bell, Check, CheckCheck, AlertTriangle, TrendingUp, Clock, X } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { AnimatePresence, motion } from "framer-motion";
import {
  useNotifications,
  useMarkNotificationsRead,
  useMarkAllNotificationsRead,
  type AppNotification,
  type NotificationType,
} from "../../hooks/useApi";
import { useNotificationStream } from "../../hooks/useNotificationStream";
import { StatusIndicator } from "../ui/StatusIndicator";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ─── Icon & colour helpers ────────────────────────────────────────────────────

function NotificationIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case "loan_approved":
      return <Check className="h-4 w-4 text-ok" />;
    case "repayment_confirmed":
    case "cash_pickup_ready":
    case "cash_pickup_redeemed":
      return <CheckCheck className="h-4 w-4 text-fg-muted" />;
    case "repayment_due":
      return <Clock className="h-4 w-4 text-warning" />;
    case "loan_defaulted":
      return <AlertTriangle className="h-4 w-4 text-danger" />;
    case "score_changed":
      return <TrendingUp className="h-4 w-4 text-fg-muted" />;
    default:
      return <Bell className="h-4 w-4 text-fg-muted" />;
  }
}

function iconBg(type: NotificationType): string {
  switch (type) {
    case "loan_approved":
      return "bg-subtle";
    case "repayment_confirmed":
    case "cash_pickup_ready":
    case "cash_pickup_redeemed":
      return "bg-subtle";
    case "repayment_due":
      return "bg-subtle";
    case "loan_defaulted":
      return "bg-subtle";
    case "score_changed":
      return "bg-subtle";
    default:
      return "bg-subtle";
  }
}

function loanPath(loanId?: number): string | undefined {
  return loanId !== undefined ? `/loans/${loanId}` : undefined;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ─── NotificationItem ─────────────────────────────────────────────────────────

function NotificationItem({
  notification,
  onRead,
  onNavigate,
}: {
  notification: AppNotification;
  onRead: (id: number) => void;
  onNavigate: (path: string) => void;
}) {
  const path = loanPath(notification.loanId);

  const handleClick = () => {
    if (!notification.read) onRead(notification.id);
    if (path) onNavigate(path);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleClick();
    }
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className={cn(
        "flex gap-3 px-4 py-3 transition-colors",
        path ? "cursor-pointer hover:bg-subtle" : "cursor-default",
        !notification.read && "bg-subtle/60",
      )}
      onClick={handleClick}
      onKeyDown={path ? handleKeyDown : undefined}
      tabIndex={path ? 0 : undefined}
      role={path ? "button" : undefined}
      aria-label={
        path
          ? `${notification.title}. ${notification.read ? "" : "Unread. "}Press to view loan.`
          : notification.title
      }
    >
      {/* Icon */}
      <div
        className={cn(
          "mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full",
          iconBg(notification.type),
        )}
      >
        <NotificationIcon type={notification.type} />
      </div>

      {/* Text */}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate text-sm",
            notification.read ? "font-normal text-fg-muted" : "font-semibold text-fg",
          )}
        >
          {notification.title}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">{notification.message}</p>
        <p className="mt-1 text-xs text-fg-muted">{relativeTime(notification.createdAt)}</p>
      </div>

      {/* Unread dot – decorative; state is conveyed via aria-label above */}
      {!notification.read && (
        <StatusIndicator
          label="Unread"
          tone="info"
          className="mt-1 shrink-0"
          title="Unread notification"
        />
      )}
    </motion.li>
  );
}

// ─── NotificationDropdown ────────────────────────────────────────────────────

export function NotificationDropdown() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Notifications");
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Real-time SSE stream (no-op when unauthenticated)
  useNotificationStream();

  const { data, isLoading } = useNotifications();
  const markRead = useMarkNotificationsRead();
  const markAllRead = useMarkAllNotificationsRead();

  const notifications = data?.notifications ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  // Close on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        !buttonRef.current?.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  const handleBellClick = () => {
    setOpen((v: boolean) => !v);
  };

  const handleReadOne = (id: number) => {
    markRead.mutate([id]);
  };

  const handleMarkAllRead = () => {
    markAllRead.mutate();
  };

  const handleNavigate = (path: string) => {
    router.push(`/${locale}${path}`);
    setOpen(false);
  };

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        ref={buttonRef}
        onClick={handleBellClick}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-[10px] border border-line text-fg transition-colors hover:bg-subtle"
      >
        <Bell className="h-5 w-5" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key="badge"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              title={`${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`}
              className={cn(
                "absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-canvas bg-danger px-1 text-[9px] font-semibold text-canvas",
              )}
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {/* Dropdown panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            key="panel"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-80 sm:w-96 overflow-hidden rounded-xl border border-line bg-surface shadow-xl z-50"
            role="dialog"
            aria-label="Notifications panel"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-fg">Notifications</h2>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    disabled={markAllRead.isPending}
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-link hover:bg-subtle disabled:opacity-50 transition-colors"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Mark all read
                  </button>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1 text-fg-muted hover:bg-subtle transition-colors"
                  aria-label="Close notifications"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* List */}
            <div className="max-h-[28rem] overflow-y-auto overscroll-contain">
              {isLoading ? (
                <div className="flex flex-col gap-2 px-4 py-6">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex gap-3 animate-pulse">
                      <div className="h-8 w-8 rounded-full bg-subtle" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-3/4 rounded bg-subtle" />
                        <div className="h-3 w-full rounded bg-subtle" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                  <Bell className="h-8 w-8 text-fg-muted" />
                  <p className="text-sm text-fg-muted">No notifications yet</p>
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  <AnimatePresence initial={false}>
                    {notifications.map((n) => (
                      <NotificationItem
                        key={n.id}
                        notification={n}
                        onRead={handleReadOne}
                        onNavigate={handleNavigate}
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>

            {/* Footer */}
            {notifications.length > 0 && (
              <div className="border-t border-line px-4 py-2">
                <button
                  onClick={() => {
                    router.push(`/${locale}/notifications`);
                    setOpen(false);
                  }}
                  className="w-full text-center text-xs font-medium text-link hover:text-fg py-1 transition-colors"
                >
                  {t("viewAll")}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
