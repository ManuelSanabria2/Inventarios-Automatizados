"use client";

import { useEffect } from "react";

export function PwaRegistration() {
  useEffect(() => {
    // Si no se puede registrar, la app sigue funcionando sin aviso sin conexión.
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);

  return null;
}
