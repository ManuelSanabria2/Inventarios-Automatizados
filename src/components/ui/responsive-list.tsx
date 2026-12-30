import type { ReactNode } from "react";
import { Card } from "./card";
import { cn } from "./cn";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { Skeleton } from "./skeleton";

export interface ResponsiveColumn<T> {
  id: string;
  header: string;
  cell: (item: T) => ReactNode;
  primary?: boolean;
  hideOnMobile?: boolean;
  align?: "left" | "right";
}

export interface ResponsiveListProps<T> {
  items: readonly T[];
  columns: readonly ResponsiveColumn<T>[];
  getKey: (item: T, index: number) => string;
  onRowClick?: (item: T) => void;
  loading?: boolean;
  skeletonCount?: number;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  className?: string;
  /** Fila compacta para móvil. Sin ella se muestra una tarjeta por elemento. */
  mobileRow?: (item: T) => ReactNode;
}

export function ResponsiveList<T>({
  items,
  columns,
  getKey,
  onRowClick,
  loading = false,
  skeletonCount = 3,
  error,
  onRetry,
  emptyTitle = "No hay registros todavía",
  emptyDescription = "Cuando agregues elementos aparecerán aquí.",
  emptyAction,
  className,
  mobileRow,
}: ResponsiveListProps<T>) {
  if (loading) {
    return (
      <div className={cn("space-y-3", className)} aria-busy="true">
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <Card key={index} className="p-4">
            <Skeleton className="h-5 w-2/3" />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState message={error} onRetry={onRetry} className={className} />
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={className}
      />
    );
  }

  const primaryColumn = columns.find((col) => col.primary) ?? columns[0];
  const secondaryColumns = columns.filter(
    (col) => col.id !== primaryColumn?.id && !col.hideOnMobile
  );

  return (
    <div className={cn("w-full", className)}>
      {mobileRow && (
        <Card className="overflow-hidden md:hidden">
          <ul className="divide-y divide-border-subtle">
            {items.map((item, index) => (
              <li key={getKey(item, index)}>{mobileRow(item)}</li>
            ))}
          </ul>
        </Card>
      )}
      {/* Vista móvil: tarjetas apiladas */}
      <div className={cn("space-y-3 md:hidden", mobileRow && "hidden")}>
        {(mobileRow ? [] : items).map((item, index) => {
          const key = getKey(item, index);
          const cardBody = (
            <div className="space-y-2 px-4 py-3">
              {primaryColumn ? (
                <div className="text-base font-semibold text-foreground break-words">
                  {primaryColumn.cell(item)}
                </div>
              ) : null}
              {secondaryColumns.length > 0 ? (
                <dl className="grid grid-cols-1 gap-1 border-t border-border-subtle pt-2">
                  {secondaryColumns.map((col) => (
                    <div
                      key={col.id}
                      className="flex items-baseline justify-between gap-3 text-sm"
                    >
                      <dt className="shrink-0 text-foreground-muted">
                        {col.header}
                      </dt>
                      <dd className="min-w-0 text-right font-medium tabular-nums text-foreground wrap-anywhere">
                        {col.cell(item)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          );

          if (onRowClick) {
            return (
              <Card key={key} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => onRowClick(item)}
                  className="block w-full text-left transition-colors hover:bg-surface-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50 cursor-pointer"
                >
                  {cardBody}
                </button>
              </Card>
            );
          }

          return <Card key={key}>{cardBody}</Card>;
        })}
      </div>

      {/* Vista escritorio/tableta: tabla */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border-subtle bg-surface-muted/70 text-sm font-medium text-foreground-muted">
                {columns.map((col) => (
                  <th
                    key={col.id}
                    scope="col"
                    className={cn(
                      "px-4 py-3",
                      col.align === "right" && "text-right"
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {items.map((item, index) => {
                const key = getKey(item, index);
                return (
                  <tr
                    key={key}
                    onClick={onRowClick ? () => onRowClick(item) : undefined}
                    className={cn(
                      "transition-colors",
                      onRowClick && "cursor-pointer hover:bg-surface-muted/50"
                    )}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.id}
                        className={cn(
                          "px-4 py-2.5 text-foreground",
                          col.align === "right" && "text-right tabular-nums"
                        )}
                      >
                        {col.cell(item)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
