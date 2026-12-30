"use client";

import { useOnlineStatus } from "@/lib/connection";
import { WifiOffIcon } from "@/components/ui/icons";

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 left-0 right-0 z-50 px-4 py-2 border-b border-warning-border bg-warning-bg text-warning-fg text-xs font-medium text-center sm:text-sm sm:px-6 sm:py-2.5"
    >
      <span className="flex items-center justify-center gap-1.5 sm:justify-start">
        <WifiOffIcon className="h-4 w-4" />
        Sin conexión — algunas acciones están desactivadas hasta que regrese
        internet.
      </span>
    </div>
  );
}
