import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";
import { FieldWrapper, getDescribedBy } from "./field-wrapper";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leadingIcon?: ReactNode;
  wrapperClassName?: string;
}

export const controlBaseClass =
  "min-h-11 w-full rounded-lg border bg-surface px-3.5 py-2 text-base text-foreground placeholder:text-foreground-muted/75 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-65";

export function Input({
  id,
  label,
  hint,
  error,
  required,
  leadingIcon,
  className,
  wrapperClassName,
  ...props
}: InputProps) {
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
      <div className="relative flex items-center">
        {leadingIcon ? (
          <span className="pointer-events-none absolute left-3 text-foreground-muted">
            {leadingIcon}
          </span>
        ) : null}
        <input
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={getDescribedBy(inputId, error, hint)}
          className={cn(
            controlBaseClass,
            error
              ? "border-error focus-visible:ring-error/45"
              : "border-border",
            leadingIcon ? "pl-10" : undefined,
            className
          )}
          {...props}
        />
      </div>
    </FieldWrapper>
  );
}
