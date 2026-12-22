import { expect, it, vi } from "vitest";
import { readPage } from "./read-pages";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(location);
  },
}));

const filters = { q: "T 1/2 & gas" };
const missing = {
  status: 416,
  data: null,
  count: null,
  error: { code: "PGRST103" },
};
const empty = { status: 200, data: [], count: 0, error: null };

it.each([missing, empty])(
  "recupera la primera página con los filtros si la página desaparece ($status)",
  (response) => {
    expect(() => readPage(response, 3, "/inventory", filters)).toThrow(
      "/inventory?q=T+1%2F2+%26+gas&page=1"
    );
  }
);

it("permite una búsqueda vacía sin redirecciones repetidas", () => {
  expect(readPage(empty, 1, "/inventory", filters).total).toBe(0);
  expect(() => readPage(missing, 1, "/inventory", filters)).toThrow(
    "No se pudo consultar"
  );
});

it("propaga errores de acceso en lugar de devolver una lista vacía", () => {
  expect(() =>
    readPage(
      { ...missing, status: 403, error: { code: "42501" } },
      2,
      "/inventory",
      filters
    )
  ).toThrow("No se pudo consultar");
});
