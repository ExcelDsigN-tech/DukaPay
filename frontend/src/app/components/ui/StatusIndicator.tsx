import { CheckCircle2, AlertTriangle, Clock3, HelpCircle, type LucideIcon } from "lucide-react";

type StatusTone = "success" | "danger" | "warning" | "info" | "neutral";

const TONE_STYLES: Record<StatusTone, string> = {
  success: "text-ok",
  danger: "text-danger",
  warning: "text-warning",
  info: "text-link",
  neutral: "text-fg-muted",
};

const DOT_STYLES: Record<StatusTone, string> = {
  success: "bg-ok",
  danger: "bg-danger",
  warning: "bg-warning",
  info: "bg-link",
  neutral: "bg-fg-muted",
};

const DEFAULT_ICONS: Record<StatusTone, LucideIcon> = {
  success: CheckCircle2,
  danger: AlertTriangle,
  warning: Clock3,
  info: Clock3,
  neutral: HelpCircle,
};

interface StatusIndicatorProps {
  label: string;
  tone: StatusTone;
  className?: string;
  title?: string;
  icon?: LucideIcon;
  iconOnly?: boolean;
}

export function StatusIndicator({
  label,
  tone,
  className = "",
  title,
  icon,
  iconOnly = false,
}: StatusIndicatorProps) {
  const Icon = icon ?? DEFAULT_ICONS[tone];

  return (
    <span
      role="status"
      aria-label={title ?? label}
      title={title ?? label}
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${TONE_STYLES[tone]} ${className}`}
    >
      {iconOnly ? (
        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      ) : (
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[tone]}`} />
      )}
      <span>{label}</span>
    </span>
  );
}
