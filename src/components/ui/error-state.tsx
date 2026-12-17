import { Button } from "./button";
import { cn } from "./cn";
import { XCircleIcon } from "./icons";

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  className?: string;
}

export function ErrorState({
  title = "No pudimos cargar la información",
  message,
  onRetry,
  retryLabel = "Reintentar",
  retrying = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-error-border bg-error-bg px-5 py-8 text-center text-error-fg",
        className
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-error">
        <XCircleIcon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm opacity-90">{message}</p>
      {onRetry ? (
        <div className="mt-4">
          <Button
            variant="outline"
            onClick={onRetry}
            loading={retrying}
            loadingText="Reintentando..."
          >
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
