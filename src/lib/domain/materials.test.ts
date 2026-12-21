import { it, expect } from "vitest";
import { aliasSchema, materialSchema, buildMaterialFilter } from "./materials";

const item = { code: " C01 ", name: "Codo", unit: "und" };
it("limpia textos, admite unidades libres y cantidades opcionales", () => {
  expect(
    materialSchema.parse({
      ...item,
      unit: " tramo ",
      category: " ",
      min_stock: "0",
      max_reasonable_qty: "",
    })
  ).toEqual({
    ...item,
    code: "C01",
    unit: "tramo",
    category: null,
    min_stock: 0,
    max_reasonable_qty: null,
  });
  expect(
    materialSchema.parse({ ...item, max_reasonable_qty: "1,125" })
      .max_reasonable_qty
  ).toBe(1.125);
});
it.each([
  { code: " " },
  { name: "" },
  { unit: " " },
  { min_stock: -1 },
  { min_stock: "0.0001" },
  { max_reasonable_qty: "0" },
  { max_reasonable_qty: "1e12" },
  { min_stock: Infinity },
])("rechaza %o", (change) => {
  expect(materialSchema.safeParse({ ...item, ...change }).success).toBe(false);
});
it("exige un identificador válido y un alias con contenido", () => {
  const materialId = "de000000-0000-4000-8000-000000000001";
  expect(aliasSchema.safeParse({ materialId, alias: " " }).success).toBe(false);
  expect(
    aliasSchema.safeParse({ materialId: "otro", alias: "A" }).success
  ).toBe(false);
  expect(aliasSchema.parse({ materialId, alias: " Tee " }).alias).toBe("Tee");
});
it("envía el texto literal al normalizador SQL sin componer expresiones de filtro", () => {
  expect(
    buildMaterialFilter({
      q: '  CÓDO 3/4" %_,(A) ',
      category: "Gas, agua",
      status: "inactive",
      page: "2",
    })
  ).toEqual({
    page: 2,
    args: {
      p_search: 'CÓDO 3/4" %_,(A)',
      p_category: "Gas, agua",
      p_active: false,
    },
  });
  expect(buildMaterialFilter({ status: "active" }).args.p_active).toBe(true);
  expect(
    buildMaterialFilter({ q: ["a", "b"], page: "-4", status: "xx" })
  ).toEqual({ page: 1, args: { p_search: "", p_category: "" } });
});
