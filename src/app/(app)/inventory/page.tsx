import Form from "next/form";
import { SearchIcon } from "@/components/ui/icons";
import Link from "next/link";
import { InventoryActions } from "@/components/domain/inventory-actions";
import { readPage } from "@/lib/read-pages";
import { Pagination } from "@/components/domain/pagination";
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
          Ver catálogo
        </Link>
      }
    >
      <div className="space-y-3 sm:space-y-4">
        <nav
          aria-label="Bodegas"
          className="grid grid-cols-2 rounded-xl border border-border-subtle bg-well p-1 sm:max-w-md"
        >
          {(["Bodega principal", "Por técnico"] as const).map((name, index) => {
            const active = (index === 1) === technicians;
            return (
              <Link
                key={name}
                className={
                  "flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold " +
                  (active ? "glass-active" : "text-foreground-muted")
                }
                href={index ? "/inventory?tab=technicians" : "/inventory"}
                aria-current={active ? "page" : undefined}
              >
                {name}
              </Link>
            );
          })}
        </nav>
        <InventoryActions />
        {technicians ? (
          <TechnicianList negativeOnly={params.negative === "1"} />
        ) : (
          <MainWarehouse params={params} />
        )}
      </div>
    </AppShell>
  );
}

async function TechnicianList({ negativeOnly }: { negativeOnly: boolean }) {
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
      {negativeOnly ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>
            {negatives.length
              ? "Técnicos con saldo negativo"
              : "No hay saldos negativos"}
          </span>
          <Link className={link} href="/inventory?tab=technicians">
            Ver todos
          </Link>
        </div>
      ) : (
        negatives.length > 0 && (
          <p
            role="alert"
            className="rounded-xl border border-error-border bg-error-bg p-4 text-error-fg"
          >
            <Badge variant="error">Saldo negativo</Badge> Revisa las bodegas de{" "}
            {negatives.map((t) => t.full_name).join(", ")}.
          </p>
        )
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {(negativeOnly ? negatives : people).map((t) => (
          <Link key={t.id} href={"/technicians/" + t.id}>
            <Card className="flex h-full flex-wrap items-center justify-between gap-3 p-4 hover:border-primary">
              <div className="min-w-0 wrap-anywhere">
                <h2 className="font-sans text-base text-foreground font-semibold">
                  {t.full_name}
                </h2>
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
  const lowOnly = params.low === "1";
  const result = await db
    .rpc(
      lowOnly ? "low_stock_catalog" : "search_catalog",
      { p_search: args.p_search },
      { count: "exact" }
    )
    .order("code")
    .range(start, start + pageSize - 1);
  const { data, total, href } = readPage(result, page, "/inventory", {
    q: args.p_search,
    ...(lowOnly ? { low: "1" } : {}),
  });

  return (
    <>
      {lowOnly && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <Badge variant="warning">Stock bajo</Badge>
          <Link className={link} href="/inventory">
            Ver todo el inventario
          </Link>
        </div>
      )}
      <Form
        key={args.p_search}
        action="/inventory"
        className="flex items-end gap-3"
      >
        {lowOnly && <input type="hidden" name="low" value="1" />}
        <Input
          aria-label="Buscar por código o nombre"
          placeholder="Código o nombre"
          leadingIcon={<SearchIcon />}
          type="search"
          name="q"
          defaultValue={args.p_search}
          wrapperClassName="min-w-0"
        />
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </Form>
      <h2 className="font-sans text-sm font-medium text-foreground-muted">
        {total === 1 ? "1 material" : total + " materiales"}
      </h2>
      <ResponsiveList<CatalogItem>
        items={data}
        getKey={(v) => v.id}
        emptyTitle={
          args.p_search
            ? "No hay coincidencias"
            : lowOnly
              ? "No hay materiales con stock bajo"
              : "Sin materiales"
        }
        emptyDescription={
          args.p_search
            ? "Prueba con otro código o nombre."
            : lowOnly
              ? "Los saldos están por encima de los mínimos definidos."
              : "Agrega materiales al catálogo para ver sus saldos."
        }
        emptyAction={
          <Link
            className={link}
            href={
              args.p_search
                ? lowOnly
                  ? "/inventory?low=1"
                  : "/inventory"
                : "/materials"
            }
          >
            {args.p_search ? "Limpiar búsqueda" : "Ver catálogo"}
          </Link>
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
                {lowStock(m.main_balance, m.min_stock) &&
                  " · Mínimo " +
                    formatQuantity(m.min_stock ?? 0) +
                    " " +
                    m.unit}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <strong className="block font-semibold tabular-nums">
                {formatQuantity(m.main_balance)} {m.unit}
              </strong>
              {lowStock(m.main_balance, m.min_stock) && (
                <Badge variant="warning">Stock bajo</Badge>
              )}
            </span>
          </Link>
        )}
        columns={[
          {
            id: "material",
            primary: true,
            header: "Material",
            cell: (m) => (
              <Link
                href={"/materials/" + m.id}
                className="inline-flex min-h-11 items-center text-base font-medium text-foreground wrap-anywhere hover:text-primary hover:underline"
              >
                {m.name}
              </Link>
            ),
          },
          {
            id: "code",
            header: "Código",
            cell: (m) => <span className="code-label">{m.code}</span>,
          },
          {
            id: "balance",
            header: "Saldo",
            align: "right",
            cell: (m) => (
              <div className="space-y-1">
                <strong className="text-base font-semibold tabular-nums">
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
      <Pagination page={page} total={total} href={href} />
    </>
  );
}
