"use client";

import { useEffect, useId, type ReactNode } from "react";
import { cn } from "./cn";
import { XMarkIcon } from "./icons";

export interface ModalShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  variant: "dialog" | "sheet";
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function ModalShell({
  open,
  onOpenChange,
  title,
  description,
  variant,
  footer,
  children,
  className,
}: ModalShellProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  const isSheet = variant === "sheet";

  return (
    <div
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onOpenChange(false);
        }
      }}
      className={cn(
        "fixed inset-0 z-50 flex justify-center bg-black/55 backdrop-blur-[1px]",
        isSheet ? "items-end md:items-center md:p-4" : "items-center p-4"
      )}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "flex max-h-[85dvh] w-full flex-col border border-border bg-surface text-foreground shadow-xl",
          isSheet
            ? "rounded-t-2xl pb-[env(safe-area-inset-bottom)] md:max-w-lg md:rounded-2xl md:pb-0"
            : "max-w-md rounded-2xl",
          className
        )}
      >
        {isSheet ? (
          <div
            className="flex justify-center pt-2.5 md:hidden"
            aria-hidden="true"
          >
            <span className="h-1.5 w-10 rounded-full bg-border" />
          </div>
        ) : null}

        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-lg font-semibold leading-snug text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="mt-1 text-sm text-foreground-muted"
              >
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => onOpenChange(false)}
            className="-mr-1.5 -mt-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-foreground-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
          >
            <XMarkIcon />
          </button>
        </div>

        {children ? (
          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            {children}
          </div>
        ) : null}

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle px-4 py-3 sm:px-5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
