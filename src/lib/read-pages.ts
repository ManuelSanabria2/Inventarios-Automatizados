import "server-only";
import { redirect } from "next/navigation";

export function readPage<T>(
  result: {
    data: T[] | null;
    count: number | null;
    error: { code: string } | null;
    status: number;
  },
  page: number,
  pathname: string,
  filters: Record<string, string>
) {
  const href = (n: number) =>
    pathname + "?" + new URLSearchParams({ ...filters, page: String(n) });
  // Si la lista se acortó, PostgREST puede responder con un rango inválido o sin filas.
  if (
    page > 1 &&
    ((result.status === 416 && result.error?.code === "PGRST103") ||
      (!result.error && result.data?.length === 0))
  )
    redirect(href(1));
  if (result.error || !result.data)
    throw new Error("No se pudo consultar la lista.");
  return { data: result.data, total: result.count ?? 0, href };
}

export async function readPages<T>(
  read: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
) {
  const items: T[] = [];
  const size = 500;
  for (;;) {
    const { data, error } = await read(items.length, items.length + size - 1);
    if (error || !data) throw new Error("No se pudo consultar la lista.");
    items.push(...data);
    if (data.length < size) return items;
  }
}
