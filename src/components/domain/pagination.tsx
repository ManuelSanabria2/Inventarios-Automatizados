import Link from "next/link";
import { pageSize } from "@/lib/domain/materials";

type Props = {
  page: number;
  total: number;
  href: (page: number) => string;
};

const link =
  "inline-flex min-h-11 items-center font-medium text-primary hover:underline";

export function Pagination({ page, total, href }: Props) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last === 1) return null;
  return (
    <nav
      aria-label="Paginación"
      className="grid grid-cols-[1fr_auto_1fr] items-center text-sm"
    >
      {page > 1 && (
        <Link className={link} href={href(page - 1)} rel="prev">
          Anterior
        </Link>
      )}
      <span
        className="col-start-2 tabular-nums text-foreground-muted"
        aria-current="page"
      >
        Página {page} de {last}
      </span>
      {page < last && (
        <Link
          className={link + " justify-self-end"}
          href={href(page + 1)}
          rel="next"
        >
          Siguiente
        </Link>
      )}
    </nav>
  );
}
