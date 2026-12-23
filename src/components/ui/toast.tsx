"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cn } from "./cn";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  XCircleIcon,
  XMarkIcon,
} from "./icons";

export type ToastVariant = "ok" | "warning" | "error" | "neutral";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const variantClasses: Record<ToastVariant, string> = {
  ok: "border-success-border bg-success-bg text-success-fg",
  warning: "border-warning-border bg-warning-bg text-warning-fg",
  error: "border-error-border bg-error-bg text-error-fg",
  neutral: "border-border bg-surface text-foreground",
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case "ok":
      return <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />;
    case "warning":
      return <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />;
    case "error":
      return <XCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />;
    case "neutral":
      return <InformationCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />;
  }
}

export interface ToastBannerProps {
  title: string;
  description?: string;
  variant?: ToastVariant;
  onDismiss?: () => void;
  className?: string;
}

export function ToastBanner({
  title,
  description,
  variant = "neutral",
  onDismiss,
  className,
}: ToastBannerProps) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border p-3.5 shadow-md",
        variantClasses[variant],
        className
      )}
    >
      <ToastIcon variant={variant} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug">{title}</p>
        {description ? (
          <p className="mt-0.5 text-sm opacity-90">{description}</p>
        ) : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          aria-label="Cerrar notificación"
          onClick={onDismiss}
          className="-mr-1 -mt-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg opacity-80 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current cursor-pointer"
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      title,
      description,
      variant = "neutral",
      durationMs = 4500,
    }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setItems((prev) => [
        ...prev.slice(-3),
        { id, title, description, variant },
      ]);

      if (durationMs > 0) {
        window.setTimeout(() => {
          dismiss(id);
        }, durationMs);
      }
    },
    [dismiss]
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        role="region"
        aria-label="Notificaciones"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:w-96"
      >
        {items.map((item) => (
          <div key={item.id} className="pointer-events-auto">
            <ToastBanner
              title={item.title}
              description={item.description}
              variant={item.variant}
              onDismiss={() => dismiss(item.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast debe usarse dentro de ToastProvider.");
  }
  return context;
}
