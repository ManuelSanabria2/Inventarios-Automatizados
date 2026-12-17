import Link from "next/link";
import {
  AppShell,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export default function HomePage() {
  const showDevCatalog = process.env.NODE_ENV !== "production";

  return (
    <AppShell
      title="Inicio"
      subtitle="Control de inventarios para contratistas"
    >
      <Card>
        <CardHeader>
          <CardTitle>inv-contratista</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-base text-foreground-muted">
            Base visual lista para gestionar la bodega principal, las bodegas
            por técnico y la revisión de hojas de consumo.
          </p>
          {showDevCatalog ? (
            <div>
              <Link
                href="/dev/ui"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Ver catálogo de componentes
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </AppShell>
  );
}
