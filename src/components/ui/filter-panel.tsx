"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "./cn";
import { ChevronDownIcon } from "./icons";

export interface FilterPanelProps {
  /** Cantidad de filtros aplicados, visible aunque el panel esté cerrado. */
  count: number;
  children: ReactNode;
  className?: string;
}

/** En móvil muestra los filtros al pulsar el botón. Desde tableta siempre son visibles. */
export function FilterPanel({ count, children, className }: FilterPanelProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-sm font-medium md:hidden"
      >
        <span>
          Filtros
          {count > 0 && (
            <span className="text-primary">
              {" · "}
              {count === 1 ? "1 aplicado" : count + " aplicados"}
            </span>
          )}
        </span>
        <ChevronDownIcon
          className={cn(
            "size-5 text-foreground-muted transition-transform motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      <div id={id} className={cn("max-md:pt-2 md:block", !open && "hidden")}>
        {children}
      </div>
    </div>
  );
}
