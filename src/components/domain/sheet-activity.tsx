"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type Activity = {
  count: number;
  pending: string[];
  stuck: string[];
  ready: string[];
  failed: string[];
};
type Notice = { id: string; ready: boolean };
const Context = createContext({
  orgId: "",
  maxMb: 15,
  count: 0,
  notices: [] as Notice[],
  offline: false,
  watch: (() => {}) as (ids: string[]) => void,
  dismiss: (() => {}) as (id: string) => void,
  retry: () => {},
});
export const useSheetActivity = () => useContext(Context);

export function SheetActivity({
  children,
  orgId,
  maxMb,
}: {
  children: ReactNode;
  orgId: string;
  maxMb: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const [offline, setOffline] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const pending = useRef(new Set<string>());
  const last = useRef("");
  const [refresh, setRefresh] = useState(0);
  const retry = useCallback(() => setRefresh((n) => n + 1), []);
  const watch = useCallback(
    (ids: string[]) => {
      const size = pending.current.size;
      for (const id of ids) pending.current.add(id);
      if (pending.current.size !== size) retry();
    },
    [retry]
  );
  const dismiss = (id: string) =>
    setNotices((old) => old.filter((n) => n.id !== id));
  useEffect(() => {
    let stopped = false;
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (stopped || busy || document.hidden) return;
      busy = true;
      clearTimeout(timer);
      let repeat = pathname === "/sheets";
      try {
        const ids = [...pending.current];
        const response = await fetch("/api/sheets/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ids),
          // La consulta solo lee. Al navegar, ignoramos la respuesta anterior.
          signal: AbortSignal.timeout(10000),
          keepalive: ids.length < 1000,
          redirect: "error",
        });
        if (!response.ok) throw new Error();
        const data: Activity = await response.json();
        if (stopped) return;
        const key = JSON.stringify([data.count, data.pending, data.stuck]);
        const changed = last.current !== "" && last.current !== key;
        last.current = key;
        pending.current = new Set(data.pending);
        repeat ||= data.pending.length > 0;
        setCount(data.count);
        setOffline(false);
        const arrived = [
          ...data.ready.map((id) => ({ id, ready: true })),
          ...data.failed.map((id) => ({ id, ready: false })),
        ];
        setNotices((old) => {
          const remaining = old.filter(
            (n) =>
              !pathname.startsWith("/sheets/" + n.id) && !ids.includes(n.id)
          );
          return [...arrived, ...remaining];
        });
        if (
          (changed || arrived.length) &&
          (pathname === "/sheets" ||
            ids.some((id) => pathname === "/sheets/" + id))
        )
          router.refresh();
      } catch {
        if (!stopped) {
          setOffline(true);
          repeat = true;
        }
      } finally {
        busy = false;
        if (!stopped && repeat) timer = setTimeout(poll, 4000);
      }
    }
    timer = setTimeout(poll, 0);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [pathname, router, refresh]);
  return (
    <Context.Provider
      value={{ orgId, maxMb, count, notices, offline, watch, dismiss, retry }}
    >
      {children}
    </Context.Provider>
  );
}

export function ObserveProcessing({ ids }: { ids: string[] }) {
  const { watch } = useSheetActivity();
  useEffect(() => watch(ids), [watch, ids]);
  return null;
}
export function SheetNotices() {
  const { notices, offline, retry, dismiss } = useSheetActivity();
  return (
    <div aria-live="polite">
      {offline && (
        <p className="mb-3 text-sm text-error">
          No se pudo actualizar el estado de las hojas.{" "}
          <button onClick={retry} className="min-h-11 font-medium underline">
            Reintentar
          </button>
        </p>
      )}
      {notices.map(({ id, ready }) => (
        <div
          key={id}
          className={
            "mb-3 flex items-center gap-2 rounded-xl px-3 text-sm " +
            (ready ? "bg-primary/10 text-primary" : "bg-error-bg text-error-fg")
          }
        >
          <Link
            href={"/sheets/" + id + (ready ? "/review" : "")}
            onClick={() => dismiss(id)}
            className="flex min-h-11 flex-1 items-center py-2 font-medium"
          >
            {ready
              ? "Hoja lista para revisar · Abrir revisión"
              : "No se pudo leer la hoja · Ver opciones"}
          </Link>
          <button
            className="min-h-11 min-w-11 text-xl"
            aria-label="Cerrar aviso"
            onClick={() => dismiss(id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
