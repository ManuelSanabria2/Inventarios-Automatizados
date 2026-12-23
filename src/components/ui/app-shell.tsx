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
  CubeIcon,
  DocumentTextIcon,
  EllipsisHorizontalIcon,
  HomeIcon,
  UsersIcon,
} from "./icons";

export interface NavDestination {
  label: string;
  href: string;
  icon: ReactNode;
}

const DEFAULT_DESTINATIONS: readonly NavDestination[] = [
  { label: "Inicio", href: "/dashboard", icon: <HomeIcon /> },
  { label: "Hojas", href: "/sheets", icon: <DocumentTextIcon /> },
  { label: "Inventario", href: "/inventory", icon: <CubeIcon /> },
  { label: "Equipo", href: "/technicians", icon: <UsersIcon /> },
  { label: "Más", href: "/settings", icon: <EllipsisHorizontalIcon /> },
];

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
  const badge =
    count > 0 ? (
      <span
        role="img"
        aria-label={count + " por revisar"}
        className="absolute -right-3 -top-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-4 text-primary-foreground"
      >
        {count}
      </span>
    ) : null;
  const currentPath = activeHref ?? pathname;

  return (
    <div className="flex min-h-dvh w-full min-w-0 bg-background text-foreground">
      {/* Barra lateral en pantallas medianas y grandes */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col md:border-r md:border-border-subtle md:bg-surface md:pt-[env(safe-area-inset-top)] md:pl-[env(safe-area-inset-left)]">
        <div className="flex h-16 items-center border-b border-border-subtle px-5">
          <Link
            href="/dashboard"
            className="inline-flex items-center text-base font-bold tracking-tight text-foreground"
          >
            inv-contratista
          </Link>
        </div>
        <nav aria-label="Navegación principal" className="flex-1 space-y-1 p-3">
          {DEFAULT_DESTINATIONS.map((item) => {
            const active = isRouteActive(currentPath, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                )}
              >
                <span className="relative shrink-0">
                  {item.icon}
                  {item.href === "/sheets" && badge}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col md:pl-64">
        <header className="sticky top-0 z-20 border-b border-border-subtle bg-surface/95 backdrop-blur pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {DEFAULT_DESTINATIONS.map((item) => {
            const active = isRouteActive(currentPath, item.href);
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
                    {item.href === "/sheets" && badge}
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
