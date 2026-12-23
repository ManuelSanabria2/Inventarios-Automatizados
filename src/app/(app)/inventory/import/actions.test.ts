import { beforeEach, expect, it, vi } from "vitest";
import { importStockIn, stockMaterials, stockProgress } from "./actions";
import { describeBatches } from "@/lib/domain/excel/stock-import";
const { limit, rpc, requireUser, from } = vi.hoisted(() => ({
  rpc: vi.fn(),
  limit: vi.fn(),
  requireUser: vi.fn(),
  from: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: (name: string, args: unknown) =>
      name === "take_import_slot" ? limit(args) : rpc(name, args),
    from,
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const ref = {
  text: " Remisión 1234 ",
  importId: "de000000-0000-4000-8000-000000000001",
  fileHash: "a".repeat(64),
  planHash: "b".repeat(64),
  batch: 1,
  total: 2,
};
const row = {
  rowNumber: 2,
  code: "T01",
  materialId: "de000000-0000-4000-8000-000000000002",
  unit: "m",
  quantity: "1,5",
};
const progress = {
  outcome: "applied",
  completed: 1,
  total: 2,
  appliedRows: 1,
  importId: ref.importId,
};
beforeEach(() => {
  vi.resetAllMocks();
  limit.mockResolvedValue({ data: true, error: null });
  requireUser.mockResolvedValue({ orgId: "empresa" });
  rpc.mockResolvedValue({ data: progress, error: null });
});
it("envía solo los campos revalidados, la clave y la referencia", async () => {
  const result = await importStockIn(
    [{ ...row, org_id: "otra", warehouse_id: "otra" }],
    ref
  );
  expect(requireUser).toHaveBeenCalledOnce();
  expect(rpc).toHaveBeenCalledWith("import_stock_batch", {
    p_import_id: ref.importId,
    p_reference: "Remisión 1234",
    p_file_hash: ref.fileHash,
    p_plan_hash: ref.planHash,
    p_batch: 1,
    p_total: 2,
    p_items: [
      { material_id: row.materialId, unit: "m", code: "T01", quantity: 1.5 },
    ],
  });
  expect(result).toEqual({ ok: true, data: progress });
});
it.each([
  { text: " " },
  { batch: 3 },
  { batch: 0 },
  { importId: "falso" },
  { fileHash: "x" },
  { planHash: "" },
])("exige referencia y metadatos válidos %o", async (change) => {
  expect(await importStockIn([row], { ...ref, ...change })).toMatchObject({
    ok: false,
    error: { code: "INVALID_REFERENCE" },
  });
  expect(rpc).not.toHaveBeenCalled();
});
it.each([0, -1, 0.0001, "3 kg", null, true])(
  "no deja pasar cantidad %s",
  async (quantity) => {
    expect((await importStockIn([{ ...row, quantity }], ref)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  }
);
it("rechaza vacíos, duplicados y más de 500 antes de registrar", async () => {
  for (const rows of [[], [row, row], Array(501).fill(row)])
    expect((await importStockIn(rows, ref)).ok).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});
it("muestra un material que dejó de estar activo entre vista previa y envío", async () => {
  rpc.mockResolvedValue({ error: { message: "INVALID_MATERIAL" }, data: null });
  expect(await importStockIn([row], ref)).toMatchObject({
    ok: false,
    error: { code: "INVALID_MATERIAL" },
  });
});
it("conserva la advertencia de duplicado y la clave original", async () => {
  rpc.mockResolvedValue({
    data: { ...progress, outcome: "duplicate", completed: 2 },
    error: null,
  });
  expect(
    await importStockIn([row], { ...ref, importId: row.materialId })
  ).toMatchObject({
    ok: true,
    data: { importId: ref.importId, outcome: "duplicate", completed: 2 },
  });
});
it("explica qué lotes se aplicaron y cuáles faltan", () => {
  expect(describeBatches(2, 5)).toBe(
    "Lotes aplicados: 1 a 2. Pendientes: 3 a 5."
  );
  expect(describeBatches(0, 1)).toContain("Pendientes: 1.");
});
it("sin sesión no se consulta ni se escribe", async () => {
  requireUser.mockRejectedValue(new Error("login"));
  await expect(stockMaterials(["T01"])).rejects.toThrow("login");
  await expect(importStockIn([row], ref)).rejects.toThrow("login");
  await expect(stockProgress(ref)).rejects.toThrow("login");
  expect(from).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});

it.each([
  [2, ref.importId, ref.planHash, "applied"],
  [2, row.materialId, ref.planHash, "duplicate"],
  [1, ref.importId, ref.planHash, "previous"],
  [1, ref.importId, "f".repeat(64), "changed"],
] as const)(
  "recupera el avance de la empresa tras perder la respuesta (%s, %s, %s, %s)",
  async (completed, id, hash, outcome) => {
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          import_id: id,
          completed_batches: completed,
          total_batches: 2,
          applied_rows: completed,
          plan_hash: hash,
        },
        error: null,
      }),
    };
    from.mockReturnValue(query);
    expect(await stockProgress(ref)).toMatchObject({
      ok: true,
      data: { completed, outcome, importId: id },
    });
    expect(from).toHaveBeenCalledWith("stock_imports");
    expect(query.eq.mock.calls).toEqual([
      ["org_id", "empresa"],
      ["file_hash", ref.fileHash],
      ["reference", "Remisión 1234"],
    ]);
    expect(rpc).not.toHaveBeenCalled();
  }
);

it("detiene consultas y escrituras si se agota la cuota del usuario", async () => {
  limit.mockResolvedValue({ data: false, error: null });
  const results = await Promise.all([
    importStockIn([row], ref),
    stockMaterials(["T01"]),
    stockProgress(ref),
  ]);
  for (const result of results)
    expect(result).toMatchObject({ ok: false, error: { code: "RATE_LIMIT" } });
  expect(limit).toHaveBeenCalledWith({ p_scope: "action" });
  expect(rpc).not.toHaveBeenCalled();
});
it("no importa ni expone detalles si falla la reserva", async () => {
  limit.mockRejectedValue(new Error("detalle privado"));
  const result = await importStockIn([row], ref);
  expect(result).toMatchObject({
    ok: false,
    error: { code: "LIMIT_UNAVAILABLE" },
  });
  expect(JSON.stringify(result)).not.toContain("detalle privado");
  expect(rpc).not.toHaveBeenCalled();
});
