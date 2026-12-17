import { useId, type InputHTMLAttributes } from "react";
import { cn } from "./cn";
import { FieldWrapper, getDescribedBy } from "./field-wrapper";
import { controlBaseClass } from "./input";

export interface NumberInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode"
> {
  label?: string;
  hint?: string;
  error?: string;
  unit?: string;
  allowDecimal?: boolean;
  wrapperClassName?: string;
}

export function NumberInput({
  id,
  label,
  hint,
  error,
  required,
  unit,
  allowDecimal = true,
  className,
  wrapperClassName,
  ...props
}: NumberInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <FieldWrapper
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      <div className="flex items-stretch gap-2">
        <input
          id={inputId}
          type="text"
          inputMode={allowDecimal ? "decimal" : "numeric"}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={getDescribedBy(inputId, error, hint)}
          className={cn(
            controlBaseClass,
            "tabular-nums",
            error
              ? "border-error focus-visible:ring-error/45"
              : "border-border",
            className
          )}
          {...props}
        />
        {unit ? (
          <span className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-border bg-surface-muted px-3 text-sm font-medium text-foreground-muted">
            {unit}
          </span>
        ) : null}
      </div>
    </FieldWrapper>
  );
}
