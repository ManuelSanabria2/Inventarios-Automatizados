import Form from "next/form";
import Link from "next/link";
import {
  AppShell,
  Badge,
  Card,
  EmptyState,
  Button,
  Input,
  ResponsiveList,
} from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  formatQuantity,
  pageSize,
  buildMaterialFilter,
  type CatalogItem,
  type SearchParams,
} from "@/lib/domain/materials";

import { getTechnicians } from "@/lib/team";
import { lowStock } from "@/lib/domain/inventory";

const link =
  "inline-flex items-center justify-center min-h-11 text-primary font-semibold text-sm";
const actions = [
  ["Asignar material", "/inventory/assign"],
  ["Recibir devolución", "/inventory/return"],
  ["Movimientos", "/inventory/movements"],
  ["Ajustar inventario", "/inventory/adjust"],
] as const;

export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const params = await searchParams;
  const technicians = params.tab === "technicians";
  return (
    <AppShell
      title="Inventario"
      actions={
        <Link href="/materials" className={link}>
          Catálogo de materiales
        </Link>
      }
    >
      <div className="space-y-5">
        <nav
          aria-label="Bodegas"
          className="grid grid-cols-2 rounded-xl border border-border-subtle bg-surface-muted p-1 sm:max-w-md"
        >
          {(["Bodega principal", "Por técnico"] as const).map((name, index) => {
            const active = (index === 1) === technicians;
            return (
              <Link
                key={name}
                className={
                  "flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold " +
                  (active
                    ? "bg-surface text-primary shadow-sm"
                    : "text-foreground-muted")
                }
                href={index ? "/inventory?tab=technicians" : "/inventory"}
                aria-current={active ? "page" : undefined}
              >
                {name}
              </Link>
            );
          })}
        </nav>
        <nav
          aria-label="Operaciones"
          className="grid grid-cols-2 gap-2 lg:grid-cols-4"
        >
          {actions.map(([label, href]) => (
            <Link
              key={href}
              className={
                link +
                " rounded-lg border border-border bg-surface px-2 text-center hover:bg-surface-muted"
              }
              href={href}
            >
              {label}
            </Link>
          ))}
        </nav>
        {technicians ? <TechnicianList /> : <MainWarehouse params={params} />}
      </div>
    </AppShell>
  );
}

async function TechnicianList() {
  const people = await getTechnicians();
  const negatives = people.filter((p) => p.has_negative);
  if (!people.length)
    return (
      <EmptyState
        title="Aún no tienes técnicos"
        action={
          <Link href="/technicians" className={link}>
            Registrar técnico
          </Link>
        }
      />
    );
  return (
    <>
      {negatives.length > 0 && (
        <p
          role="alert"
          className="rounded-xl border border-error-border bg-error-bg p-4 text-error-fg"
        >
          <Badge variant="error">Saldo negativo</Badge> Revisa las bodegas de{" "}
          {negatives.map((t) => t.full_name).join(", ")}.
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {people.map((t) => (
          <Link key={t.id} href={"/technicians/" + t.id}>
            <Card className="flex h-full flex-wrap items-center justify-between gap-3 p-4 hover:border-primary">
              <div className="min-w-0 wrap-anywhere">
                <h2 className="font-semibold text-primary">{t.full_name}</h2>
                <p className="text-sm text-foreground-muted">
                  {t.item_count === 1
                    ? "1 material con saldo"
                    : t.item_count + " materiales con saldo"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!t.is_active && <Badge>Inactivo</Badge>}
                {t.has_negative ? (
                  <Badge variant="error">Saldo negativo</Badge>
                ) : (
                  <span className="text-sm text-foreground-muted">
                    Ver bodega →
                  </span>
                )}
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}

async function MainWarehouse({ params }: { params: SearchParams }) {
  const { page, args } = buildMaterialFilter(params);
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

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{count ?? 0} materiales</h2>
        <Link className={link} href="/inventory/import">
          Importar ingresos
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
              <div className="space-y-1">
                <strong>
                  {formatQuantity(m.main_balance)} {m.unit}
                </strong>
                {lowStock(m.main_balance, m.min_stock) && (
                  <div>
                    <Badge variant="warning">Stock bajo</Badge>
                    <div className="text-xs text-foreground-muted">
                      Mínimo {formatQuantity(m.min_stock ?? 0)} {m.unit}
                    </div>
                  </div>
                )}
              </div>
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
        <span className="self-center text-sm text-foreground-muted">
          Página {page} de {Math.max(1, Math.ceil((count ?? 0) / pageSize))}
        </span>
        {start + pageSize < (count ?? 0) && (
          <Link className={link} href={href(page + 1)}>
            Siguiente
          </Link>
        )}
      </nav>
    </>
  );
}
