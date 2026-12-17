import { notFound } from "next/navigation";
import { UiCatalogClient } from "./catalog-client";

export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <UiCatalogClient />;
}
