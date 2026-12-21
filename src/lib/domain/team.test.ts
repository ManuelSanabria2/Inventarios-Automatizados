import { describe, expect, it } from "vitest";
import {
  technicianSchema,
  installationSchema,
  statusChangeSchema,
  technicianOptions,
  installationOptions,
  matchesInstallation,
} from "./team";

const tech = {
  id: "fdbec3dd-c3ae-42f7-9411-81cc05464d92",
  full_name: "Óscar Ruiz",
  phone: "310 555 5555",
  is_active: true,
  item_count: 0,
  has_negative: false,
};
const work = {
  id: "23",
  code: "P-01",
  name: "Edificio Belén",
  address: "Carrera 15",
  status: "open",
};
describe("Técnicos", () => {
  it("recorta el nombre y admite teléfono opcional", () => {
    expect(
      technicianSchema.parse({
        full_name: "   Ana Pérez ",
        phone: "   ",
        is_active: false,
        org_id: "otra",
      })
    ).toEqual({ full_name: "Ana Pérez", phone: null });
    expect(technicianSchema.parse({ full_name: "Ana" }).phone).toBeNull();
  });
  it.each(["3001234567", "+57 (300) 123-4567", null])("acepta %s", (phone) => {
    expect(technicianSchema.safeParse({ ...tech, phone }).success).toBe(true);
  });
  it.each([
    { full_name: "  " },
    { phone: "---" },
    { phone: "télefono" },
    { phone: 300 },
  ])("rechaza %o", (fields) => {
    expect(technicianSchema.safeParse({ ...tech, ...fields }).success).toBe(
      false
    );
  });
  it("omite inactivos sin saldo e identifica los que aún deben resolverlo", () => {
    const inactive = { ...tech, is_active: false };
    expect(
      technicianOptions([tech, { ...inactive, id: "inactivo" }]).map(
        (t) => t.value
      )
    ).toEqual([tech.id]);
    const pending = technicianOptions([
      { ...inactive, item_count: 1, has_negative: true },
    ]);
    expect(pending[0]?.label).toContain("Inactivo con saldo");
    expect(pending[0]?.hint).toContain("Saldo negativo");
  });
  it("requiere un estado booleano y un identificador válido", () => {
    const change = {
      kind: "technician",
      id: tech.id,
      active: false,
      acknowledged: false,
    };
    expect(statusChangeSchema.safeParse(change).success).toBe(true);
    expect(
      statusChangeSchema.safeParse({ ...change, active: "false" }).success
    ).toBe(false);
    expect(
      statusChangeSchema.safeParse({ ...change, id: "otro" }).success
    ).toBe(false);
  });
});
describe("Instalaciones", () => {
  it("conserva ceros en códigos e ignora cambios de organización y estado al editar", () => {
    expect(
      installationSchema.parse({
        ...work,
        code: " 001 ",
        address: " ",
        status: "closed",
        org_id: "otra",
      })
    ).toEqual({ code: "001", name: work.name, address: null });
  });
  it.each([{ code: "  " }, { name: " " }, { code: 40 }, { address: 5 }])(
    "rechaza %o",
    (fields) => {
      expect(installationSchema.safeParse({ ...work, ...fields }).success).toBe(
        false
      );
    }
  );
  it.each(["belen", "P-0", "cARRera"])("busca %s y combina estado", (q) => {
    expect(matchesInstallation(work, q, "open")).toBe(true);
    expect(matchesInstallation(work, q, "closed")).toBe(false);
  });
  it("solo permite seleccionar instalaciones abiertas", () => {
    expect(
      installationOptions([work, { ...work, status: "closed", id: "24" }])
    ).toEqual([
      { value: work.id, label: "P-01 · Edificio Belén", hint: work.address },
    ]);
  });
  it("rechaza estados distintos de abierta o cerrada", () => {
    expect(
      statusChangeSchema.safeParse({
        kind: "installation",
        id: tech.id,
        status: "draft",
      }).success
    ).toBe(false);
  });
});
