import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";
import { CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from "./icons";

export type BadgeVariant = "ok" | "warning" | "error" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: ReactNode;
}

const variantClasses: Record<BadgeVariant, string> = {
  ok: "border-success-border bg-success-bg text-success-fg",
  warning: "border-warning-border bg-warning-bg text-warning-fg",
  error: "border-error-border bg-error-bg text-error-fg",
  neutral: "border-border bg-surface-muted text-foreground-muted",
};

function getDefaultIcon(variant: BadgeVariant): ReactNode {
  switch (variant) {
    case "ok":
      return <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />;
    case "warning":
      return <ExclamationTriangleIcon className="h-3.5 w-3.5 shrink-0" />;
    case "error":
      return <XCircleIcon className="h-3.5 w-3.5 shrink-0" />;
    case "neutral":
      return null;
  }
}

export function Badge({
  variant = "neutral",
  icon,
  className,
  children,
  ...props
}: BadgeProps) {
  const renderedIcon = icon === undefined ? getDefaultIcon(variant) : icon;

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-tight",
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {renderedIcon}
      <span className="truncate">{children}</span>
    </span>
  );
}
