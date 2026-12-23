import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatQuantity } from "@/lib/domain/materials";
import { movementNames, signed, localTime } from "@/lib/domain/inventory";
import { AppShell, Card } from "@/components/ui";
import {
  CubeIcon,
  DocumentTextIcon,
  InboxIcon,
  UsersIcon,
  XCircleIcon,
} from "@/components/ui/icons";

const summarySchema = z.object({
  organization: z.string(),
  has_catalog: z.boolean(),
  review: z.int().nonnegative(),
  failed: z.int().nonnegative(),
  low: z.int().nonnegative(),
  negative: z.int().nonnegative(),
  popular: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        unit: z.string(),
        quantity: z.number().positive(),
      })
    )
    .max(5),
  recent: z
    .array(
      z.object({
        id: z.string(),
        created_at: z.string(),
        movement_type: z.enum(
          Object.keys(movementNames) as (keyof typeof movementNames)[]
        ),
        material_name: z.string(),
        warehouse_name: z.string(),
        quantity: z.number(),
        unit: z.string(),
        sheet_id: z.string().nullable(),
      })
    )
    .max(10),
});
type Summary = z.infer<typeof summarySchema>;

const indicators = [
  {
    key: "review",
    label: "Hojas por revisar",
    href: "/sheets?tab=review",
    icon: DocumentTextIcon,
    tone: "bg-primary/10 text-primary",
  },
  {
    key: "failed",
    label: "Hojas con error",
    href: "/sheets?tab=failed",
    icon: XCircleIcon,
    tone: "bg-error-bg text-error",
  },
  {
    key: "low",
    label: "Materiales con stock bajo",
    href: "/inventory?low=1",
    icon: CubeIcon,
    tone: "bg-warning-bg text-warning",
  },
  {
    key: "negative",
    label: "Técnicos con saldo negativo",
    href: "/inventory?tab=technicians&negative=1",
    icon: UsersIcon,
    tone: "bg-error-bg text-error",
  },
] as const;

function Indicators({ summary }: { summary: Summary }) {
  return (
    <nav
      aria-label="Pendientes"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      {indicators.map(({ key, label, href, icon: Icon, tone }) => (
        <Link key={key} href={href} className="group block">
          <Card className="h-full p-3 transition-colors group-hover:border-primary sm:p-4">
            <div className="mb-2 flex items-center gap-2">
              <span
                className={
                  "shrink-0 rounded-lg p-2 " +
                  (summary[key]
                    ? tone
                    : "bg-surface-muted text-foreground-muted")
                }
              >
                <Icon className="size-5" />
              </span>
              <strong className="min-w-0 text-2xl tracking-tight tabular-nums">
                {summary[key]}
              </strong>
              <span
                aria-hidden
                className="ml-auto text-foreground-muted group-hover:text-primary"
              >
                →
              </span>
            </div>
            <span className="block text-sm font-medium leading-snug">
              {label}
            </span>
          </Card>
        </Link>
      ))}
    </nav>
  );
}

const actions = [
  { label: "Subir hojas", href: "/sheets/new", icon: DocumentTextIcon },
  { label: "Asignar material", href: "/inventory/assign", icon: UsersIcon },
  { label: "Importar ingreso", href: "/inventory/import", icon: InboxIcon },
];

function QuickActions() {
  return (
    <nav
      aria-label="Accesos rápidos"
      className="grid grid-cols-3 gap-2 sm:gap-3"
    >
      {actions.map(({ label, href, icon: Icon }, index) => (
        <Link
          key={href}
          href={href}
          className={
            "flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 text-center text-sm leading-tight font-semibold sm:flex-row sm:gap-2 " +
            (index === 0
              ? "border-primary bg-primary text-primary-foreground hover:bg-primary-hover"
              : "border-border bg-surface text-primary hover:border-primary")
          }
        >
          <Icon className="size-5 shrink-0" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

const actionLink =
  "inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline";

function Consumption({ items }: { items: Summary["popular"] }) {
  const highest = items[0]?.quantity;
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h2 className="text-lg font-semibold tracking-tight">
        Materiales más consumidos
      </h2>
      <p className="text-sm text-foreground-muted">Últimos 30 días</p>
      {highest ? (
        <ol aria-label="Consumo por material" className="mt-3 space-y-1">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={"/materials/" + item.id}
                className="block py-2 hover:text-primary"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
                  <span className="font-medium">{item.name}</span>
                  <strong className="font-semibold tabular-nums">
                    {formatQuantity(item.quantity)} {item.unit}
                  </strong>
                </div>
                <div
                  aria-hidden
                  className="mt-2 h-2 rounded-full bg-surface-muted"
                >
                  <div
                    className="h-full min-w-px rounded-full bg-primary"
                    style={{ width: (item.quantity / highest) * 100 + "%" }}
                  />
                </div>
                <span className="mt-1 block text-xs text-foreground-muted">
                  {item.code}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-4 text-sm text-foreground-muted">
          Cuando confirmes una hoja, verás aquí el consumo de materiales.
          <div>
            <Link className={actionLink} href="/sheets?tab=review">
              Revisar hojas →
            </Link>
          </div>
        </div>
      )}
    </Card>
  );
}

function Recent({ items }: { items: Summary["recent"] }) {
  return (
    <Card className="min-w-0 px-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 py-2">
        <h2 className="text-lg font-semibold tracking-tight">
          Últimos movimientos
        </h2>
        <Link href="/inventory/movements" className={actionLink}>
          Ver todos →
        </Link>
      </div>
      {items.length ? (
        <ul
          aria-label="Últimos movimientos"
          className="divide-y divide-border-subtle border-t border-border-subtle"
        >
          {items.map((item) => (
            <li key={item.id} className="relative py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                {item.sheet_id ? (
                  <Link
                    href={"/sheets/" + item.sheet_id}
                    className="font-medium text-primary after:absolute after:inset-0 hover:underline"
                  >
                    {item.material_name}
                    <span className="sr-only"> · Ver hoja</span>
                  </Link>
                ) : (
                  <span className="font-medium">{item.material_name}</span>
                )}
                <strong
                  className={
                    "font-semibold tabular-nums " +
                    (item.quantity > 0 ? "text-success" : "")
                  }
                >
                  {signed(item.quantity)} {item.unit}
                </strong>
              </div>
              <div className="text-foreground-muted">
                {movementNames[item.movement_type]} · {item.warehouse_name}
              </div>
              <time
                dateTime={item.created_at}
                className="text-xs text-foreground-muted"
              >
                {localTime(item.created_at)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pb-3 text-sm text-foreground-muted">
          Aún no hay movimientos en tus bodegas.
          <div>
            <Link className={actionLink} href="/inventory/import">
              Registrar el primer ingreso →
            </Link>
          </div>
        </div>
      )}
    </Card>
  );
}

export default async function Dashboard() {
  const { profile } = await requireUser();
  const db = await createClient();
  const { data, error } = await db.rpc("dashboard_summary");
  if (error) throw new Error("No se pudo consultar el inicio.");
  const summary = summarySchema.parse(data);
  return (
    <AppShell title="Inicio" subtitle={summary.organization}>
      <div className="space-y-4 wrap-anywhere sm:space-y-5">
        <h2 className="text-2xl font-semibold tracking-tight">
          Hola, {profile.full_name}
        </h2>
        {!summary.has_catalog && (
          <Link
            className="block rounded-xl border border-primary/25 bg-primary/5 p-4 hover:border-primary"
            href="/materials/import"
          >
            <strong className="text-primary">
              Empieza importando tu catálogo →
            </strong>
            <p className="mt-1 text-sm text-foreground-muted">
              Descarga la plantilla de Excel y agrega tus materiales.
            </p>
          </Link>
        )}
        <Indicators summary={summary} />
        <QuickActions />
        <div className="grid items-start gap-4 lg:grid-cols-[2fr_3fr]">
          <Consumption items={summary.popular} />
          <Recent items={summary.recent} />
        </div>
      </div>
    </AppShell>
  );
}
