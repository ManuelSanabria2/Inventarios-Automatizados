"use client";

import {
  SheetNotices,
  useSheetActivity,
} from "@/components/domain/sheet-activity";
import { OfflineBanner } from "@/components/ui/offline-banner";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "./cn";
import {
  ChartBarIcon,
  CubeIcon,
  DocumentTextIcon,
  EllipsisHorizontalIcon,
  HomeIcon,
  ListChecksIcon,
  SlidersIcon,
  UsersIcon,
} from "./icons";

export interface NavDestination {
  label: string;
  href: string;
  icon: ReactNode;
}

const MAIN_DESTINATIONS: readonly NavDestination[] = [
  { label: "Inicio", href: "/dashboard", icon: <HomeIcon /> },
  { label: "Hojas", href: "/sheets", icon: <DocumentTextIcon /> },
  { label: "Inventario", href: "/inventory", icon: <CubeIcon /> },
  { label: "Equipo", href: "/technicians", icon: <UsersIcon /> },
];
const MOBILE_DESTINATIONS: readonly NavDestination[] = [
  ...MAIN_DESTINATIONS,
  { label: "Más", href: "/settings", icon: <EllipsisHorizontalIcon /> },
];
const DESKTOP_DESTINATIONS: readonly NavDestination[] = [
  ...MAIN_DESTINATIONS,
  { label: "Reportes", href: "/reports", icon: <ChartBarIcon /> },
  { label: "Reglas", href: "/rules", icon: <ListChecksIcon /> },
  { label: "Ajustes", href: "/settings", icon: <SlidersIcon /> },
];
// En móvil, estas pantallas se abren desde «Más».
const MORE_ROUTES = ["/settings", "/reports", "/rules"];

export interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  activeHref?: string;
}

function isRouteActive(pathname: string, href: string): boolean {
  if (
    href === "/inventory" &&
    (pathname === "/materials" || pathname.startsWith("/materials/"))
  )
    return true;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
  activeHref,
}: AppShellProps) {
  const pathname = usePathname();
  const { count } = useSheetActivity();
  const badge = (className: string) =>
    count > 0 ? (
      <span
        role="img"
        aria-label={count + " por revisar"}
        className={cn(
          "rounded-[5px] bg-primary text-center font-semibold text-primary-foreground",
          className
        )}
      >
        {count}
      </span>
    ) : null;
  const currentPath = activeHref ?? pathname;

  return (
    <div className="flex min-h-dvh w-full min-w-0 text-foreground">
      {/* Barra lateral en pantallas medianas y grandes */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col md:border-r md:border-border-subtle glass-bar md:pt-[env(safe-area-inset-top)] md:pl-[env(safe-area-inset-left)]">
        <div className="flex h-16 items-center border-b border-border-subtle px-5">
          <Link
            href="/dashboard"
            className="font-display text-xl font-semibold text-foreground"
          >
            Gestión de inventarios
          </Link>
        </div>
        <nav aria-label="Navegación principal" className="flex-1 space-y-1 p-3">
          {DESKTOP_DESTINATIONS.map((item) => {
            const active = isRouteActive(currentPath, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "glass-active [&_svg]:text-primary"
                    : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                )}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="flex-1">{item.label}</span>
                {item.href === "/sheets" &&
                  badge("min-w-5 px-1.5 text-xs leading-5 tabular-nums")}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col md:pl-64">
        <header className="sticky top-0 z-20 border-b border-border-subtle glass-bar pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-semibold sm:text-2xl">
                {title}
              </h1>
              {subtitle ? (
                <p className="truncate text-xs text-foreground-muted sm:text-sm">
                  {subtitle}
                </p>
              ) : null}
            </div>
            {actions ? (
              <div className="flex shrink-0 items-center gap-2">{actions}</div>
            ) : null}
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 md:pt-6 md:pb-8">
          <OfflineBanner />
          <SheetNotices />
          {children}
        </main>
      </div>

      {/* Barra inferior fija en móvil con 5 destinos */}
      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle glass-bar pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_DESTINATIONS.map((item) => {
            const active =
              item.href === "/settings"
                ? MORE_ROUTES.some((href) => isRouteActive(currentPath, href))
                : isRouteActive(currentPath, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[54px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium leading-tight transition-colors",
                    active
                      ? "text-primary font-semibold"
                      : "text-foreground-muted hover:text-foreground"
                  )}
                >
                  <span className="relative shrink-0">
                    {item.icon}
                    {item.href === "/sheets" &&
                      badge(
                        "absolute -right-3 -top-1.5 min-w-4 px-1 text-[10px] leading-4"
                      )}
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
