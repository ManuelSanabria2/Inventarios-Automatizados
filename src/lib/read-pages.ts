import "server-only";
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
