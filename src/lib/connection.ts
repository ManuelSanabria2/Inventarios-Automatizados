"use client";

import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

export function useOnlineStatus() {
  // En Node existe navigator, pero no navigator.onLine. El servidor siempre asume conexión.
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
}
