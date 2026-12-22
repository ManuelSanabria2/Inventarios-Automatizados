"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { pdfClient } from "@/lib/pdf";
import { ChevronDownIcon } from "@/components/ui/icons";
import { originalUrl } from "./actions";

type Point = { x: number; y: number };
const origin = { x: 0, y: 0, scale: 1 };
function gesture(points: Map<number, Point>) {
  const [a, b] = [...points.values()];
  if (!a) return null;
  if (!b) return { ...a, distance: 0 };
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}
const tool =
  "grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/15 disabled:opacity-40 focus-visible:outline-white";
export function Viewer({
  id,
  pdf,
  url,
}: {
  id: string;
  pdf: boolean;
  url: string | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(url);
  const [error, setError] = useState(!url);
  const [loading, setLoading] = useState(!!url);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [collapsed, setCollapsed] = useState(false);
  const [angle, setAngle] = useState(0);
  const [view, setView] = useState(origin);
  const points = useRef(new Map<number, Point>());
  const tap = useRef<{ time: number; point: Point } | null>(null);
  const start = useRef<Point | null>(null);
  function point(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - r.left - r.width / 2,
      y: e.clientY - r.top - r.height / 2,
    };
  }
  function zoom(factor: number, from: Point = origin, to: Point = from) {
    const w = viewport.current?.clientWidth ?? 0,
      h = viewport.current?.clientHeight ?? 0;
    setView((v) => {
      const scale = Math.min(8, Math.max(1, v.scale * factor));
      const clamp = (x: number, bound: number) =>
        Math.max(-bound, Math.min(bound, x));
      return {
        scale,
        x: clamp(
          to.x + ((v.x - from.x) * scale) / v.scale,
          (w * (scale - 1)) / 2
        ),
        y: clamp(
          to.y + ((v.y - from.y) * scale) / v.scale,
          (h * (scale - 1)) / 2
        ),
      };
    });
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (error || loading) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    points.current.set(e.pointerId, p);
    start.current = points.current.size === 1 ? p : null;
    if (!start.current) tap.current = null;
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const list = points.current;
    if (!list.has(e.pointerId)) return;
    const before = gesture(list)!;
    const p = point(e);
    if (
      start.current &&
      Math.hypot(p.x - start.current.x, p.y - start.current.y) > 8
    )
      start.current = null;
    list.set(e.pointerId, p);
    const after = gesture(list)!;
    zoom(before.distance ? after.distance / before.distance : 1, before, after);
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    points.current.delete(e.pointerId);
    if (!start.current) return;
    const p = point(e),
      last = tap.current;
    start.current = null;
    if (
      last &&
      e.timeStamp - last.time < 340 &&
      Math.hypot(last.point.x - p.x, last.point.y - p.y) < 35
    ) {
      if (view.scale > 1) setView(origin);
      else zoom(2.5, p);
      tap.current = null;
    } else tap.current = { time: e.timeStamp, point: p };
  }
  useEffect(() => {
    if (!source) return;
    let disposed = false;
    const controller = new AbortController();
    let task:
      | ReturnType<Awaited<ReturnType<typeof pdfClient>>["getDocument"]>
      | undefined;
    async function load() {
      const response = await fetch(source!, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      if (pdf) {
        const lib = await pdfClient();
        const data = await response.arrayBuffer();
        if (disposed) return;
        task = lib.getDocument({ data });
        const doc = await task.promise;
        if (!disposed) setDocument(doc);
      } else {
        const image = await createImageBitmap(await response.blob(), {
          imageOrientation: "from-image",
        });
        const target = canvas.current;
        if (!disposed && target) {
          target.width = image.width;
          target.height = image.height;
          target.getContext("2d")!.drawImage(image, 0, 0);
          setLoading(false);
        }
        image.close();
      }
    }
    void load().catch(() => {
      if (!disposed) setError(true);
    });
    return () => {
      disposed = true;
      controller.abort();
      void task?.destroy();
    };
  }, [pdf, source]);
  useEffect(() => {
    if (!document) return;
    let disposed = false;
    let cancel: (() => void) | undefined;
    async function render() {
      const sheet = await document!.getPage(page);
      if (disposed || !canvas.current) return;
      const base = sheet.getViewport({ scale: 1 });
      const size = sheet.getViewport({
        scale: 2400 / Math.max(base.width, base.height),
      });
      const target = canvas.current;
      target.width = Math.ceil(size.width);
      target.height = Math.ceil(size.height);
      const job = sheet.render({ canvas: target, viewport: size });
      cancel = () => job.cancel();
      await job.promise;
      if (!disposed) setLoading(false);
    }
    void render().catch(() => {
      if (!disposed) setError(true);
    });
    return () => {
      disposed = true;
      cancel?.();
    };
  }, [document, page]);

  async function retry() {
    setError(false);
    setLoading(true);
    setDocument(null);
    setSource(null);
    try {
      const renewed = await originalUrl(id);
      if (!renewed) throw new Error();
      setSource(renewed);
    } catch {
      setError(true);
    }
  }
  return (
    <section
      aria-label="Documento original"
      className="flex min-h-0 shrink-0 flex-col group-data-compact/editor:hidden bg-slate-900 text-white md:h-full md:flex-1"
    >
      <div
        ref={viewport}
        className={
          (collapsed ? "hidden md:grid " : "grid ") +
          "relative h-[24dvh] min-h-0 touch-none select-none place-items-center overflow-hidden bg-slate-950 md:h-auto md:flex-1 [container-type:size]"
        }
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => {
          points.current.delete(e.pointerId);
          start.current = null;
          tap.current = null;
        }}
      >
        <canvas
          ref={canvas}
          aria-label={pdf ? "Página " + page : "Foto original"}
          role="img"
          className="pointer-events-none absolute max-w-none object-contain"
          style={{
            width: angle % 180 ? "100cqh" : "100cqw",
            height: angle % 180 ? "100cqw" : "100cqh",
            opacity: loading || error ? 0 : 1,
            transform:
              "translate(" +
              view.x +
              "px," +
              view.y +
              "px) scale(" +
              view.scale +
              ") rotate(" +
              angle +
              "deg)",
          }}
        />
        {error ? (
          <button
            className="relative min-h-11 rounded-lg bg-white/10 px-3 text-sm"
            onClick={() => void retry()}
          >
            No se pudo abrir · Reintentar
          </button>
        ) : loading ? (
          <span role="status" className="text-sm">
            Abriendo original…
          </span>
        ) : null}
      </div>
      <div className="flex min-h-11 items-center justify-between px-2 text-sm">
        <button
          className="flex min-h-11 items-center gap-1 px-1 md:hidden"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <ChevronDownIcon
            className={"size-4 " + (!collapsed ? "rotate-180" : "")}
          />
          {collapsed ? "Mostrar original" : "Ocultar"}
        </button>
        <span className="hidden pl-2 font-medium md:block">Original</span>
        <div
          className={
            (collapsed ? "hidden md:flex " : "flex ") + "min-w-0 items-center"
          }
        >
          {pdf && document && (
            <select
              aria-label="Página del PDF"
              className="h-11 max-w-20 bg-slate-900 text-white"
              value={page}
              onChange={(e) => {
                setLoading(true);
                setView(origin);
                setPage(Number(e.target.value));
              }}
            >
              {Array.from({ length: document.numPages }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1} / {document.numPages}
                </option>
              ))}
            </select>
          )}
          <button
            className={tool}
            aria-label="Alejar"
            disabled={view.scale <= 1}
            onClick={() => zoom(1 / 1.6)}
          >
            <span className="text-xl">−</span>
          </button>
          <button
            className={tool}
            aria-label="Acercar"
            disabled={view.scale >= 8}
            onClick={() => zoom(1.6)}
          >
            <span className="text-xl">+</span>
          </button>
          {[-1, 1].map((dir) => (
            <button
              key={dir}
              className={tool}
              aria-label={"Girar a la " + (dir === 1 ? "derecha" : "izquierda")}
              onClick={() => {
                setAngle(angle + 90 * dir);
                setView(origin);
              }}
            >
              <svg
                className={"size-5 " + (dir === 1 ? "-scale-x-100" : "")}
                viewBox="0 0 24 24"
                stroke="currentColor"
                fill="none"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M3 4v6h6M3 10a9 9 0 1 1 2.5 9" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
