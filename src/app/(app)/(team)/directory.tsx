"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AppShell,
  Badge,
  Button,
  Card,
  CardFooter,
  EmptyState,
  Input,
  Select,
} from "@/components/ui";
import { CubeIcon, UsersIcon } from "@/components/ui/icons";
import {
  matchesInstallation,
  searchText,
  type Technician,
  type Installation,
} from "@/lib/domain/team";
import { Editor, StatusButton } from "./editor";

type DirectoryProps =
  | { kind: "technician"; items: Technician[] }
  | { kind: "installation"; items: Installation[] };

function TechnicianCard({ item }: { item: Technician }) {
  const initials = item.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  return (
    <Card className="flex flex-col">
      <div className="flex-1 p-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg glass-active font-display text-base font-semibold"
          >
            {initials}
          </span>
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h2 className="font-sans text-base text-foreground font-semibold">
              {item.full_name}
            </h2>
            {item.phone ? (
              <a
                href={"tel:" + item.phone.replace(/[^+\d]/g, "")}
                className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
              >
                {item.phone}
              </a>
            ) : (
              <p className="text-sm text-foreground-muted">Sin teléfono</p>
            )}
          </div>
          <Badge variant={item.is_active ? "ok" : "neutral"}>
            {item.is_active ? "Activo" : "Inactivo"}
          </Badge>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-muted px-3 py-2.5 text-sm">
          <span className="flex items-center gap-2">
            <CubeIcon className="size-5 text-foreground-muted" />
            {item.item_count === 1
              ? "1 ítem en bodega"
              : item.item_count + " ítems en bodega"}
          </span>
          {item.has_negative ? (
            <Badge variant="error">Saldo negativo</Badge>
          ) : (
            <span className="text-xs text-foreground-muted">
              Sin saldos negativos
            </span>
          )}
        </div>
        {!item.is_active && item.item_count > 0 && (
          <p className="mt-3">
            <Badge variant="warning">Saldo pendiente por resolver</Badge>
          </p>
        )}
      </div>
      <CardFooter>
        <Link
          className="mr-auto inline-flex min-h-11 items-center text-sm font-medium text-primary"
          href={"/technicians/" + item.id}
        >
          Bodega
        </Link>
        <Editor kind="technician" item={item} />
        <StatusButton kind="technician" item={item} />
      </CardFooter>
    </Card>
  );
}
function InstallationCard({ item }: { item: Installation }) {
  const open = item.status === "open";
  return (
    <Card className="flex flex-col">
      <div className="flex-1 space-y-2 p-4 wrap-anywhere">
        <div className="flex items-start justify-between gap-2">
          <span className="code-label">{item.code}</span>
          <Badge variant={open ? "ok" : "neutral"} className="shrink-0">
            {open ? "Abierta" : "Cerrada"}
          </Badge>
        </div>
        <h2 className="font-sans text-base text-foreground font-semibold">
          {item.name}
        </h2>
        <p className="text-sm text-foreground-muted">
          {item.address || "Sin dirección"}
        </p>
      </div>
      <CardFooter>
        <Editor kind="installation" item={item} />
        <StatusButton kind="installation" item={item} />
      </CardFooter>
    </Card>
  );
}

export function Directory(props: DirectoryProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [limit, setLimit] = useState(24);
  const technician = props.kind === "technician";
  const filtered =
    props.kind === "technician"
      ? props.items.filter(
          (item) =>
            (!status || item.is_active === (status === "active")) &&
            searchText([item.full_name, item.phone].join(" ")).includes(
              searchText(query)
            )
        )
      : props.items.filter((item) => matchesInstallation(item, query, status));
  const tabs: [string, string][] = [
    ["/technicians", "Técnicos"],
    ["/installations", "Instalaciones"],
  ];
  const empty = !props.items.length;
  return (
    <AppShell title="Equipo" activeHref="/technicians">
      <div className="space-y-5">
        <nav
          className="grid grid-cols-2 rounded-xl border border-border-subtle bg-well p-1 sm:max-w-md"
          aria-label="Secciones del equipo"
        >
          {tabs.map(([href, label], index) => {
            const active = technician === (index === 0);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={
                  "flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold " +
                  (active
                    ? "glass-active"
                    : "text-foreground-muted hover:text-foreground")
                }
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {!empty && (
          <div className="flex justify-end">
            <Editor kind={props.kind} />
          </div>
        )}{" "}
        {!empty && (
          <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <Input
              type="search"
              label={technician ? "Buscar técnico" : "Buscar instalación"}
              placeholder={
                technician ? "Nombre o teléfono" : "Código, nombre o dirección"
              }
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(24);
              }}
            />
            <Select
              label="Estado"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setLimit(24);
              }}
              options={
                technician
                  ? [
                      { value: "", label: "Todos" },
                      { value: "active", label: "Activos" },
                      { value: "inactive", label: "Inactivos" },
                    ]
                  : [
                      { value: "", label: "Todas" },
                      { value: "open", label: "Abiertas" },
                      { value: "closed", label: "Cerradas" },
                    ]
              }
            />
          </div>
        )}
        {filtered.length === 0 ? (
          <EmptyState
            icon={technician ? <UsersIcon className="size-9" /> : undefined}
            title={
              empty
                ? technician
                  ? "Aún no tienes técnicos"
                  : "Aún no tienes instalaciones"
                : "Sin resultados"
            }
            description={
              empty
                ? technician
                  ? "Agrega tu primer técnico para crear su bodega."
                  : "Registra una obra para organizar las entregas de material."
                : "Prueba otro nombre o cambia el estado."
            }
            action={
              empty ? (
                <Editor kind={props.kind} />
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    setStatus("");
                    setQuery("");
                  }}
                >
                  Limpiar filtros
                </Button>
              )
            }
          />
        ) : (
          <div className="space-y-3">
            <p role="status" className="text-sm text-foreground-muted">
              {filtered.length}{" "}
              {technician
                ? filtered.length === 1
                  ? "técnico"
                  : "técnicos"
                : filtered.length === 1
                  ? "instalación"
                  : "instalaciones"}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {filtered
                .slice(0, limit)
                .map((item) =>
                  "full_name" in item ? (
                    <TechnicianCard key={item.id} item={item} />
                  ) : (
                    <InstallationCard key={item.id} item={item} />
                  )
                )}
            </div>
            {filtered.length > limit && (
              <Button variant="outline" onClick={() => setLimit(limit + 24)}>
                Ver más
              </Button>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
