import { beforeEach, expect, it, vi } from "vitest";
import { assignMaterial, returnMaterial } from "./actions";
import {
  addLine,
  lineError,
  transferTotals,
  parseShortage,
} from "@/lib/domain/transfers";
const { rpc, requireUser } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
}));
const reference = "df912345-2100-4000-8000-000000000010";
const technicianId = "df912345-2100-4000-8000-000000000011";
const material_id = "df912345-2100-4000-8000-000000000012";
const installationId = "df912345-2100-4000-8000-000000000013";
const item = { material_id, quantity: "1,25" };
const input = { reference, technicianId, items: [item] };
const line = {
  id: material_id,
  balance: 1.25,
  code: "T1",
  name: "Tubo",
  is_active: true,
  amount: "1,25",
  unit: "m",
};
beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ orgId: "empresa" });
  rpc.mockResolvedValue({ data: { reference, replayed: false }, error: null });
});
it("asigna sin instalación y descarta campos ajenos al movimiento", async () => {
  expect(
    await assignMaterial({ ...input, org_id: "otra", balance: 1000 })
  ).toEqual({ ok: true, data: { reference, replayed: false } });
  expect(requireUser).toHaveBeenCalledOnce();
  expect(rpc).toHaveBeenCalledWith("assign_material", {
    p_technician_id: technicianId,
    p_reference: reference,
    p_items: [{ material_id, quantity: 1.25 }],
  });
});
it("devuelve con nota, obra y la misma clave al reintentar", async () => {
  const payload = { ...input, reason: "  Sobrante  ", installationId };
  await returnMaterial(payload);
  rpc.mockResolvedValue({ data: { reference, replayed: true }, error: null });
  expect(await returnMaterial(payload)).toMatchObject({
    ok: true,
    data: { replayed: true },
  });
  expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
  expect(rpc).toHaveBeenCalledWith(
    "return_material",
    expect.objectContaining({
      p_installation_id: installationId,
      p_reason: "Sobrante",
      p_reference: reference,
    })
  );
});
it.each([
  { items: [] },
  { items: [item, item] },
  { technicianId: "" },
  { installationId: "?" },
  { reference: null },
  { items: [{ material_id, quantity: 0 }] },
  { items: [{ material_id, quantity: -1 }] },
  { items: [{ material_id, quantity: 1.0055 }] },
])("rechaza %o antes de llamar a la base", async (change) => {
  for (const send of [assignMaterial, returnMaterial])
    expect((await send({ ...input, ...change })).ok).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});
it("usa el saldo actualizado devuelto por la base", async () => {
  const shortage = { id: material_id, code: "T1", unit: "m", available: 0.5 };
  rpc.mockResolvedValue({
    error: {
      message: "INSUFFICIENT_STOCK: T1",
      details: JSON.stringify(shortage),
    },
  });
  expect(await assignMaterial(input)).toMatchObject({
    ok: false,
    error: {
      code: "INSUFFICIENT_STOCK",
      shortage,
      message: expect.stringContaining("0,5 m"),
    },
  });
});
it("bloquea cantidades excesivas y edita la misma línea", () => {
  expect(lineError(line)).toBeUndefined();
  expect(lineError({ ...line, amount: "0" })).toContain("positiva");
  expect(addLine([], { ...line, balance: 0.25 })[0]?.amount).toBe("0,25");
  expect(addLine([], line)[0]?.amount).toBe("1");
  expect(lineError({ ...line, amount: "1,251" })).toContain("1,25");
  expect(addLine([line], line)).toEqual([line]);
});
it("suma por unidad sin mezclar piezas y metros", () => {
  expect(
    transferTotals([
      line,
      { ...line, id: "dos", amount: "0,25" },
      { ...line, id: "tres", unit: "und", amount: "2" },
    ])
  ).toBe("1,5 m · 2 und");
});
it("descarta el detalle interno si el saldo devuelto no es válido", () => {
  expect(parseShortage("detalle privado")).toBeUndefined();
  expect(parseShortage("{}")).toBeUndefined();
});
it("la ausencia de sesión impide el envío", async () => {
  requireUser.mockRejectedValue(new Error("login"));
  await expect(returnMaterial(input)).rejects.toThrow("login");
  expect(rpc).not.toHaveBeenCalled();
});
