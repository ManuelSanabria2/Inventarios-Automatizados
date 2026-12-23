import { beforeEach, expect, it, vi } from "vitest";
import { importCatalog, checkCatalogCodes } from "./actions";

const { limit, rpc, requireUser } = vi.hoisted(() => ({
  rpc: vi.fn(),
  limit: vi.fn(),
  requireUser: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: (name: string, args: unknown) =>
      name === "take_import_slot" ? limit(args) : rpc(name, args),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const row = {
  code: "M1",
  name: "Tubo",
  unit: "m",
  minStock: 1.5,
  category: "PVC",
  aliases: ["Tubería"],
  rowNumber: 2,
};
const summary = { created: 1, updated: 0, rejected: [], aliasConflicts: 0 };
beforeEach(() => {
  vi.resetAllMocks();
  limit.mockResolvedValue({ data: true, error: null });
  requireUser.mockResolvedValue({ orgId: "propia" });
  rpc.mockResolvedValue({ data: summary, error: null });
});

it("autentica incluso al recibir un lote inválido y limita a 500 filas", async () => {
  for (const input of [null, {}, [], Array(501).fill(row)])
    expect(await importCatalog(input)).toMatchObject({
      ok: false,
      error: { code: "INVALID_BATCH" },
    });
  expect(requireUser).toHaveBeenCalledTimes(4);
  expect(rpc).not.toHaveBeenCalled();
});

it("no acepta la organización, la acción sugerida ni campos de inventario del navegador", async () => {
  const response = await importCatalog([
    {
      ...row,
      action: "update",
      org_id: "ajena",
      is_active: false,
      quantity: 50,
      warehouse_id: "otra",
      source: "manual",
    },
  ]);
  expect(rpc).toHaveBeenCalledWith("import_catalog", { p_rows: [row] });
  expect(response).toMatchObject({
    ok: true,
    data: { created: 1, updated: 0, skipped: 0 },
  });
});

it("omite filas inválidas sin perder los números del archivo", async () => {
  const changes = [
    { name: " " },
    { unit: "" },
    { code: "" },
    { minStock: -1 },
    { minStock: "abc" },
    { aliases: [42] },
    { aliases: ["***"] },
    { category: [] },
    { name: "---" },
  ];
  const invalid = changes.map((change, i) => ({
    ...row,
    code: "X" + i,
    rowNumber: i + 5,
    ...change,
  }));
  const response = await importCatalog([row, ...invalid]);
  expect(rpc).toHaveBeenCalledWith("import_catalog", { p_rows: [row] });
  expect(response.ok && response.data.skipped).toBe(invalid.length);
  expect(response.ok && response.data.errors.map((e) => e.rowNumber)).toEqual(
    invalid.map((r) => r.rowNumber)
  );
});

it("rechaza las dos apariciones de un código tras recortar espacios", async () => {
  const result = await importCatalog([
    row,
    { ...row, code: " M1 ", rowNumber: 4 },
  ]);
  expect(result).toMatchObject({
    ok: true,
    data: { created: 0, updated: 0, skipped: 2 },
  });
  expect(rpc).not.toHaveBeenCalled();
});

it("usa los conteos reales de la base y reporta rechazos adicionales", async () => {
  rpc.mockResolvedValue({
    data: { created: 0, updated: 1, rejected: [8], aliasConflicts: 1 },
    error: null,
  });
  expect(
    await importCatalog([row, { ...row, code: "M2", rowNumber: 8 }])
  ).toMatchObject({
    ok: true,
    data: {
      created: 0,
      updated: 1,
      skipped: 1,
      errors: [{ rowNumber: 8 }],
      aliasConflicts: 1,
    },
  });
});

it("no presenta un lote fallido como guardado", async () => {
  rpc.mockResolvedValue({
    data: null,
    error: { message: "error de base de datos" },
  });
  expect(await importCatalog([row])).toMatchObject({
    ok: false,
    error: { code: "IMPORT_FAILED" },
  });
});

it("una sesión que no supera requireUser no llega a la base", async () => {
  requireUser.mockRejectedValue(new Error("login"));
  await expect(importCatalog([row])).rejects.toThrow("login");
  expect(rpc).not.toHaveBeenCalled();
});

it("detiene consultas y escrituras si se agota la cuota del usuario", async () => {
  limit.mockResolvedValue({ data: false, error: null });
  const results = await Promise.all([
    importCatalog([row]),
    checkCatalogCodes(["M1"]),
  ]);
  for (const result of results)
    expect(result).toMatchObject({ ok: false, error: { code: "RATE_LIMIT" } });
  expect(limit).toHaveBeenCalledWith({ p_scope: "action" });
  expect(rpc).not.toHaveBeenCalled();
});
it("no importa ni expone detalles si falla la reserva", async () => {
  limit.mockRejectedValue(new Error("detalle privado"));
  const result = await importCatalog([row]);
  expect(result).toMatchObject({
    ok: false,
    error: { code: "LIMIT_UNAVAILABLE" },
  });
  expect(JSON.stringify(result)).not.toContain("detalle privado");
  expect(rpc).not.toHaveBeenCalled();
});
