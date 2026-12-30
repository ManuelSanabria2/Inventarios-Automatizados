import Link from "next/link";
import { readPage } from "@/lib/read-pages";
import { Pagination } from "@/components/domain/pagination";
import Form from "next/form";
import {
  AppShell,
  Button,
  Card,
  FilterPanel,
  Input,
  ResponsiveList,
  Select,
  Badge,
} from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  buildMaterialFilter,
  formatQuantity,
  pageSize,
  type SearchParams,
  type CatalogItem,
} from "@/lib/domain/materials";
import { MaterialEditor } from "./material-editor";

const link =
  "inline-flex min-h-11 items-center font-semibold text-primary hover:underline";
export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const { page, args } = buildMaterialFilter(await searchParams);
  const db = await createClient();
  const start = (page - 1) * pageSize;
  const [result, options] = await Promise.all([
    db
      .rpc("search_catalog", args, { count: "exact" })
      .order("code")
      .range(start, start + pageSize - 1),
    db.rpc("material_categories"),
  ]);
  if (options.error) throw new Error("No se pudo consultar el catálogo.");
  const categories = options.data;

  const status =
    args.p_active === undefined ? "" : args.p_active ? "active" : "inactive";
  const filters = { q: args.p_search, category: args.p_category, status };
  const { data, total, href } = readPage(result, page, "/materials", filters);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <AppShell
      title="Materiales"
      subtitle="Catálogo de inventario"
      actions={
        <Link className={link + " text-sm"} href="/materials/import">
          Importar catálogo
        </Link>
      }
    >
      <div className="space-y-3 sm:space-y-4">
        <Link className={link + " text-sm"} href="/inventory">
          ← Bodega principal
        </Link>
        <Card className="p-4">
          <Form
            action="/materials"
            key={JSON.stringify(filters)}
            className="space-y-2 md:space-y-3"
          >
            <div className="flex items-end gap-3">
              <Input
                name="q"
                type="search"
                label="Buscar material"
                placeholder="Código o nombre"
                defaultValue={filters.q}
                wrapperClassName="min-w-0"
              />
              <Button type="submit" variant="outline">
                Buscar
              </Button>
            </div>
            <FilterPanel
              count={[filters.category, status].filter(Boolean).length}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Select
                  name="category"
                  label="Categoría"
                  defaultValue={filters.category}
                  options={[
                    { value: "", label: "Todas" },
                    ...categories.map((value) => ({ value, label: value })),
                  ]}
                />
                <Select
                  name="status"
                  label="Estado"
                  defaultValue={status}
                  options={[
                    { value: "", label: "Todos" },
                    { value: "active", label: "Activos" },
                    { value: "inactive", label: "Inactivos" },
                  ]}
                />
              </div>
            </FilterPanel>
            {filtered && (
              <Link className={link + " text-sm"} href="/materials">
                Limpiar búsqueda y filtros
              </Link>
            )}
          </Form>
        </Card>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-sans text-sm font-semibold text-foreground-muted">
            {total === 1 ? "1 material" : total + " materiales"}
          </h2>
          <MaterialEditor categories={categories} />
        </div>
        <ResponsiveList<CatalogItem>
          items={data}
          getKey={(item) => item.id}
          emptyTitle={
            filtered || page > 1 ? "Sin resultados" : "Crea tu primer material"
          }
          emptyDescription={
            filtered || page > 1
              ? "Cambia los filtros o vuelve al catálogo completo."
              : "Usa Nuevo material para registrar un producto y su unidad."
          }
          emptyAction={
            filtered || page > 1 ? (
              <Link className={link} href="/materials">
                Ver catálogo completo
              </Link>
            ) : undefined
          }
          mobileRow={(m) => (
            <Link
              href={"/materials/" + m.id}
              className="flex justify-between gap-3 px-4 py-2.5 hover:bg-surface-muted"
            >
              <span className="min-w-0 wrap-anywhere">
                <span className="block font-medium">{m.name}</span>
                <span className="text-sm text-foreground-muted">
                  <span className="code-label">{m.code}</span>
                  {m.category && " · " + m.category}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <strong className="block font-semibold tabular-nums">
                  {formatQuantity(m.main_balance)} {m.unit}
                </strong>
                {!m.is_active && <Badge>Inactivo</Badge>}
              </span>
            </Link>
          )}
          columns={[
            {
              id: "name",
              header: "Material",
              primary: true,
              cell: (item) => (
                <Link
                  className="inline-flex min-h-11 items-center text-base font-medium text-foreground wrap-anywhere hover:text-primary hover:underline"
                  href={"/materials/" + item.id}
                >
                  {item.name}
                </Link>
              ),
            },
            {
              id: "code",
              header: "Código",
              cell: (item) => <span className="code-label">{item.code}</span>,
            },
            {
              id: "category",
              header: "Categoría",
              cell: (item) => item.category || "Sin categoría",
            },
            { id: "unit", header: "Unidad", cell: (item) => item.unit },
            {
              id: "balance",
              header: "Bodega principal",
              align: "right",
              cell: (item) => (
                <strong className="tabular-nums">
                  {formatQuantity(item.main_balance)}
                </strong>
              ),
            },
            {
              id: "status",
              header: "Estado",
              cell: (item) => (
                <Badge variant={item.is_active ? "ok" : "neutral"}>
                  {item.is_active ? "Activo" : "Inactivo"}
                </Badge>
              ),
            },
          ]}
        />
        <Pagination page={page} total={total} href={href} />
      </div>
    </AppShell>
  );
}
