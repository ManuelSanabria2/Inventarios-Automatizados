import { beforeEach, expect, it, vi } from "vitest";
import { adjustStock, previewAdjustment } from "./actions";
import {
  historyFilters,
  lowStock,
  signed,
  localTime,
} from "@/lib/domain/inventory";

const { rpc, requireUser } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
}));

const warehouseId = "bba11780-7abd-4207-81d3-207daf276412";
const materialId = "bba11780-7abd-4207-81d3-207daf276413";
const payload = {
  warehouseId,
  materialId,
  direction: "subtract",
  quantity: "1,5",
  reason: "  Tubo dañado ",
  confirmed: true,
  expected: 5,
};
const summary = {
  before: 5,
  after: 3.5,
  unit: "m",
  warehouse: "Principal",
  code: "T01",
  name: "Tubo",
};
beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ orgId: "empresa" });
  rpc.mockResolvedValue({ data: summary, error: null });
});

it.each([
  { reason: "" },
  { reason: " 1234 " },
  { reason: null },
  { expected: undefined },
  { confirmed: false },
  { confirmed: "true" },
  { direction: "other" },
  { quantity: "0" },
  { quantity: -2 },
  { quantity: "0,0123" },
  { warehouseId: "otra" },
  { materialId: "otro" },
])("bloquea ajustes inválidos %o", async (change) => {
  expect((await adjustStock({ ...payload, ...change })).ok).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});
it("la vista previa no escribe ni acepta el saldo enviado por el navegador", async () => {
  expect(await previewAdjustment({ ...payload, expected: 200 })).toEqual({
    ok: true,
    data: summary,
  });
  expect(rpc).toHaveBeenCalledWith("adjustment_preview", {
    p_warehouse_id: warehouseId,
    p_material_id: materialId,
    p_delta: -1.5,
  });
});
it("revalida y envía la resta, el motivo y el saldo revisado", async () => {
  await adjustStock({ ...payload, org_id: "otra", created_by: "otro" });
  expect(requireUser).toHaveBeenCalledOnce();
  expect(rpc).toHaveBeenCalledWith("adjust_stock", {
    p_warehouse_id: warehouseId,
    p_material_id: materialId,
    p_delta: -1.5,
    p_reason: "Tubo dañado",
    p_expected_balance: 5,
  });
});
it("acepta corregir una bodega negativa con un ingreso suficiente", async () => {
  rpc.mockResolvedValue({
    data: { ...summary, before: -2, after: 1 },
    error: null,
  });
  await adjustStock({
    ...payload,
    direction: "add",
    quantity: "3",
    expected: -2,
  });
  expect(rpc).toHaveBeenCalledWith(
    "adjust_stock",
    expect.objectContaining({ p_delta: 3, p_expected_balance: -2 })
  );
});
it.each(["BALANCE_CHANGED", "INSUFFICIENT_STOCK: T01"])(
  "rechaza %s sin volver a enviar",
  async (message) => {
    rpc.mockResolvedValue({ data: null, error: { message } });
    expect(await adjustStock(payload)).toMatchObject({
      ok: false,
      error: { code: message.split(":")[0] },
    });
    expect(rpc).toHaveBeenCalledOnce();
  }
);
it("mantiene los filtros válidos y descarta fechas, tipos e identificadores inválidos", () => {
  expect(
    historyFilters({
      from: "2024-02-29",
      to: "2025-02-29",
      type: "constructor",
      installation: "mal",
      material: materialId,
      technician: warehouseId,
    })
  ).toEqual({
    from: "2024-02-29",
    to: "",
    type: "",
    installation: "",
    material: materialId,
    technician: warehouseId,
  });
});
it("muestra el día local anterior cuando todavía es de noche en Bogotá", () => {
  expect(localTime("2026-08-21T03:30:00Z")).toContain("20");
});
it("indica el signo de los movimientos y considera mínimos iguales y mínimos nulos", () => {
  expect(signed(1.5)).toBe("+1,5");
  expect(signed(-1.5)).toBe("-1,5");
  expect(lowStock(0, null)).toBe(false);
  expect(lowStock(0, 0)).toBe(true);
  expect(lowStock(5, 5)).toBe(true);
  expect(lowStock(6, 5)).toBe(false);
});
