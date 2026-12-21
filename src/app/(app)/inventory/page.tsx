import Form from "next/form";
import Link from "next/link";
import { AppShell, Button, Input, ResponsiveList } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  formatQuantity,
  pageSize,
  buildMaterialFilter,
  type CatalogItem,
  type SearchParams,
} from "@/lib/domain/materials";

export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const { page, args } = buildMaterialFilter(await searchParams);
  const start = (page - 1) * pageSize;
  const db = await createClient();
  const { data, count, error } = await db
    .rpc("search_catalog", { p_search: args.p_search }, { count: "exact" })
    .order("code")
    .range(start, start + pageSize - 1);
  if (error) throw new Error("No se pudo consultar la bodega principal.");
  const href = (n: number) => ({
    pathname: "/inventory",
    query: { q: args.p_search, page: n },
  });
  const link =
    "inline-flex items-center min-h-11 text-primary font-semibold text-sm";
  return (
    <AppShell
      activeHref="/materials"
      title="Bodega principal"
      actions={
        <Link className={link} href="/inventory/import">
          Importar ingresos
        </Link>
      }
    >
      <div className="space-y-4">
        <Link className={link} href="/materials">
          ← Catálogo de materiales
        </Link>
        <div className="flex flex-wrap gap-3">
          <Link
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
            href="/inventory/assign"
          >
            Asignar material
          </Link>
          <Link className={link} href="/inventory/return">
            Recibir devolución
          </Link>
        </div>
        <Form
          key={args.p_search}
          action="/inventory"
          className="flex items-end gap-3"
        >
          <Input
            label="Código o nombre"
            type="search"
            name="q"
            defaultValue={args.p_search}
            wrapperClassName="min-w-0"
          />
          <Button type="submit">Buscar</Button>
        </Form>
        <ResponsiveList<CatalogItem>
          items={data}
          getKey={(v) => v.id}
          emptyTitle="Sin materiales"
          emptyDescription="Revisa la búsqueda o agrega materiales al catálogo."
          emptyAction={
            <Link className={link} href="/materials">
              Ver catálogo
            </Link>
          }
          columns={[
            {
              id: "material",
              primary: true,
              header: "Material",
              cell: (m) => (
                <Link href={"/materials/" + m.id} className={link}>
                  {m.name}
                </Link>
              ),
            },
            { id: "code", header: "Código", cell: (m) => m.code },
            {
              id: "balance",
              header: "Saldo",
              align: "right",
              cell: (m) => (
                <strong>
                  {formatQuantity(m.main_balance)} {m.unit}
                </strong>
              ),
            },
          ]}
        />
        <nav className="flex justify-between">
          {page > 1 ? (
            <Link className={link} href={href(page - 1)}>
              Anterior
            </Link>
          ) : (
            <span />
          )}
          {start + pageSize < (count ?? 0) && (
            <Link className={link} href={href(page + 1)}>
              Siguiente
            </Link>
          )}
        </nav>
      </div>
    </AppShell>
  );
}
