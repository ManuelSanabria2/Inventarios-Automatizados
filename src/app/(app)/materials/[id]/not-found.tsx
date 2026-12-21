import Link from "next/link";
export default function MissingMaterial() {
  return (
    <main className="mx-auto p-8">
      <h1 className="text-xl font-semibold">Material no encontrado</h1>
      <Link
        href="/materials"
        className="inline-flex items-center min-h-11 text-primary"
      >
        Volver al catálogo
      </Link>
    </main>
  );
}
