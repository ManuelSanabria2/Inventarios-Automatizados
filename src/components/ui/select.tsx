import { useId, type SelectHTMLAttributes } from "react";
import { cn } from "./cn";
import { FieldWrapper, getDescribedBy } from "./field-wrapper";
import { ChevronDownIcon } from "./icons";
import { controlBaseClass } from "./input";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  options: readonly SelectOption[];
  wrapperClassName?: string;
}

export function Select({
  id,
  label,
  hint,
  error,
  required,
  placeholder,
  options,
  className,
  wrapperClassName,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <FieldWrapper
      id={selectId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      <div className="relative">
        <select
          id={selectId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={getDescribedBy(selectId, error, hint)}
          className={cn(
            controlBaseClass,
            "appearance-none pr-10",
            error
              ? "border-error focus-visible:ring-error/45"
              : "border-border",
            className
          )}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted" />
      </div>
    </FieldWrapper>
  );
}
