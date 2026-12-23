"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "./cn";
import { FieldWrapper, getDescribedBy } from "./field-wrapper";
import { ChevronDownIcon, SearchIcon, XMarkIcon } from "./icons";

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ComboboxProps {
  id?: string;
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  options: readonly ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  clearable?: boolean;
  inline?: boolean;
  className?: string;
}

export function Combobox({
  id,
  label,
  hint,
  error,
  required,
  disabled = false,
  placeholder = "Selecciona una opción",
  searchPlaceholder = "Buscar…",
  emptyMessage = "No se encontraron resultados.",
  options,
  value,
  onChange,
  clearable = true,
  inline = false,
  className,
}: ComboboxProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const activeId = filteredOptionId(activeIndex);
  function filteredOptionId(index: number) {
    return listboxId + "-" + index;
  }
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((item) => item.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(normalized) ||
        (option.hint?.toLowerCase().includes(normalized) ?? false)
    );
  }, [options, query]);

  const closeMenu = () => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        closeMenu();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      searchInputRef.current?.focus();
      if (inline) searchInputRef.current?.scrollIntoView({ block: "center" });
    }
  }, [open, inline]);

  useEffect(() => {
    if (open)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId, query]);

  const handleSelect = (optionValue: string) => {
    onChange(optionValue);
    triggerRef.current?.focus();
    closeMenu();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      triggerRef.current?.focus();
      closeMenu();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
      return;
    }

    if (event.key === "Enter" && open) {
      const target = filteredOptions[activeIndex];
      event.preventDefault();
      if (target) {
        handleSelect(target.value);
      }
    }
  };

  return (
    <FieldWrapper
      id={controlId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <div
        ref={containerRef}
        className="relative w-full"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            id={controlId}
            ref={triggerRef}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex(
                  event.key === "ArrowUp" ? Math.max(0, options.length - 1) : 0
                );
                setOpen(true);
              }
            }}
            type="button"
            disabled={disabled}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={open ? listboxId : undefined}
            aria-describedby={getDescribedBy(controlId, error, hint)}
            onClick={() => {
              if (open) {
                closeMenu();
              } else {
                setOpen(true);
              }
            }}
            className={cn(
              "flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border bg-surface px-3.5 py-2 text-left text-base transition-colors cursor-pointer",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-65",
              error ? "border-error" : "border-border"
            )}
          >
            <span
              className={cn(
                "truncate",
                selectedOption ? "text-foreground" : "text-foreground-muted"
              )}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <ChevronDownIcon
              className={cn(
                "size-5 shrink-0 text-foreground-muted transition-transform",
                open && "rotate-180"
              )}
            />
          </button>

          {clearable && selectedOption && !disabled ? (
            <button
              type="button"
              aria-label={
                label
                  ? "Limpiar selección de " + label.toLowerCase()
                  : "Limpiar selección"
              }
              onClick={() => onChange("")}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {open ? (
          <div
            onKeyDown={handleKeyDown}
            className={cn(
              "mt-1.5 rounded-xl border border-border bg-surface p-2",
              !inline && "absolute left-0 right-0 z-50 shadow-lg"
            )}
          >
            <div className="relative mb-2">
              <SearchIcon className="pointer-events-none absolute size-4 left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
              <input
                ref={searchInputRef}
                type="search"
                role="combobox"
                aria-invalid={error ? true : undefined}
                aria-expanded="true"
                aria-autocomplete="list"
                aria-controls={listboxId}
                aria-activedescendant={
                  filteredOptions[activeIndex] ? activeId : undefined
                }
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="min-h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-base text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              />
            </div>

            <ul
              id={listboxId}
              role="listbox"
              aria-label={label ?? searchPlaceholder}
              className={cn(
                "overflow-y-auto overscroll-contain",
                inline ? "max-h-[30dvh]" : "max-h-56"
              )}
            >
              {filteredOptions.length === 0 ? (
                <li
                  role="option"
                  aria-disabled="true"
                  aria-selected="false"
                  className="px-3 py-3 text-sm text-foreground-muted"
                >
                  {emptyMessage}
                </li>
              ) : (
                filteredOptions.map((option, index) => {
                  const isSelected = option.value === value;
                  const isActive = index === activeIndex;
                  return (
                    <li
                      key={option.value}
                      role="option"
                      aria-selected={isSelected}
                      id={filteredOptionId(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleSelect(option.value)}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={cn(
                        "flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer",
                        isActive &&
                          "bg-surface-muted outline-2 -outline-offset-2 outline-primary",
                        isSelected && "font-semibold text-primary"
                      )}
                    >
                      <span className="w-full break-words">{option.label}</span>
                      {option.hint ? (
                        <span className="text-xs font-normal text-foreground-muted">
                          {option.hint}
                        </span>
                      ) : null}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : null}
      </div>
    </FieldWrapper>
  );
}
