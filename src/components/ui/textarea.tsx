import { useId, type TextareaHTMLAttributes } from "react";
import { cn } from "./cn";
import { FieldWrapper, getDescribedBy } from "./field-wrapper";
import { controlBaseClass } from "./input";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  wrapperClassName?: string;
}

export function Textarea({
  id,
  label,
  hint,
  error,
  required,
  rows = 3,
  className,
  wrapperClassName,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;

  return (
    <FieldWrapper
      id={textareaId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={getDescribedBy(textareaId, error, hint)}
        className={cn(
          controlBaseClass,
          "min-h-24 resize-y py-2.5",
          error ? "border-error focus-visible:ring-error/45" : "border-border",
          className
        )}
        {...props}
      />
    </FieldWrapper>
  );
}
