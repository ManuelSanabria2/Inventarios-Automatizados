import Link from "next/link";
import Form from "next/form";
import {
  AppShell,
  Button,
  Card,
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
  if (result.error || options.error)
    throw new Error("No se pudo consultar el catálogo.");
  const categories = options.data;
  const total = result.count ?? 0;
  const status =
    args.p_active === undefined ? "" : args.p_active ? "active" : "inactive";
  const filters = { q: args.p_search, category: args.p_category, status };
  const filtered = Object.values(filters).some(Boolean);
  const href = (number: number) => ({
    pathname: "/materials",
    query: { ...filters, page: number },
  });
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
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/inventory" className={link + " text-sm"}>
            Bodega principal
          </Link>
          <Link href="/inventory/assign" className={link + " text-sm"}>
            Asignar material
          </Link>
          <Link href="/inventory/return" className={link + " text-sm"}>
            Recibir devolución
          </Link>
          <Link href="/inventory/import" className={link + " text-sm"}>
            Importar ingresos
          </Link>
        </div>
        <Card className="p-4">
          <Form
            action="/materials"
            key={JSON.stringify(filters)}
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto] xl:items-end"
          >
            <Input
              name="q"
              type="search"
              label="Buscar material"
              placeholder="Código o nombre"
              defaultValue={filters.q}
            />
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
            <div className="flex gap-3 items-end">
              <Button type="submit" className="flex-1" variant="secondary">
                Buscar
              </Button>
              {filtered && (
                <Link className={link + " text-sm"} href="/materials">
                  Limpiar
                </Link>
              )}
            </div>
          </Form>
        </Card>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground-muted">
            {total === 1 ? "1 material" : total + " materiales"}
          </h2>
          <MaterialEditor categories={categories} />
        </div>
        <ResponsiveList<CatalogItem>
          items={result.data}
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
          columns={[
            {
              id: "name",
              header: "Material",
              primary: true,
              cell: (item) => (
                <Link
                  className={link + " wrap-anywhere"}
                  href={"/materials/" + item.id}
                >
                  {item.name}
                </Link>
              ),
            },
            {
              id: "code",
              header: "Código",
              cell: (item) => (
                <span className="font-mono text-sm">{item.code}</span>
              ),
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
        {(page > 1 || total > pageSize) && (
          <nav
            aria-label="Páginas del catálogo"
            className="flex justify-between items-center text-sm"
          >
            {page > 1 ? (
              <Link className={link} href={href(page - 1)}>
                Anterior
              </Link>
            ) : (
              <span />
            )}
            <span>
              Página {page} de {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            {start + pageSize < total ? (
              <Link className={link} href={href(page + 1)}>
                Siguiente
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </AppShell>
  );
}
