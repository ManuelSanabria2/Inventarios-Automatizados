import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import {
  parseReportData,
  parseReportFilters,
  localDay,
  type ReportFilters,
} from "./reports";
import { buildReportWorkbook } from "./excel/report";

describe("Filtros de los reportes", () => {
  it("abre instalaciones sin acotar la fecha", () => {
    expect(parseReportFilters({}).data).toEqual({
      kind: "installation",
      filter: "",
      from: "",
      to: "",
    });
  });
  it.each([
    { kind: "otro" },
    { filter: "inexistente" },
    { from: "2025-02-29" },
    { from: "2025-01-11", to: "2025-01-10" },
    { kind: ["sheets", "material"] },
  ])("rechaza %j", (params) => {
    expect(parseReportFilters(params).success).toBe(false);
  });
  it("admite un solo día", () => {
    expect(
      parseReportFilters({ from: "2024-02-29", to: "2024-02-29" }).success
    ).toBe(true);
  });
  it("ignora la fecha inicial en un corte de inventario", () => {
    expect(
      parseReportFilters({
        kind: "inventory",
        from: "2025-02-15",
        to: "2025-02-01",
      }).data?.from
    ).toBe("");
  });
  it("rechaza cantidades devueltas como texto", () => {
    expect(() =>
      parseReportData("inventory", {
        rows: [
          {
            code: "01",
            material: "Tubo",
            unit: "m",
            warehouse: "Luis",
            balance: "0",
          },
        ],
        sheet_count: null,
      })
    ).toThrow();
  });
});

describe("Libro de reportes", () => {
  const filters: ReportFilters = {
    kind: "technician",
    from: "2025-01-10",
    to: "2025-01-11",
    filter: "",
  };
  it("conserva ceros iniciales, decimales y saldos negativos sin interpretar fórmulas", () => {
    const rows = [
      {
        code: "001",
        material: "=2+2",
        technician: "Luz",
        unit: "m",
        consumed: 3.125,
        balance: -1.25,
      },
    ];
    const data = parseReportData("technician", { rows, sheet_count: 1 });
    const buffer = buildReportWorkbook(data, filters, "Luz");
    const { Datos, Resumen } = read(buffer, { cellNF: true }).Sheets;
    expect(Datos?.A2).toMatchObject({ t: "s", v: "=2+2" });
    expect(Datos?.A2.f).toBeUndefined();
    expect(Datos?.B2).toMatchObject({ t: "s", v: "001" });
    expect(Datos?.E2).toMatchObject({ t: "n", v: 3.125 });
    expect(Datos?.F2).toMatchObject({ t: "n", v: -1.25 });
    expect(Resumen?.B3.w).toBe("10/01/2025");
    expect(Resumen?.B6).toMatchObject({ t: "n", v: 1 });
  });
  it("guarda la fecha civil y alertas como valores de Excel", () => {
    const row = {
      id: "abc",
      filename: "hoja.pdf",
      status: "Confirmada",
      day: "2024-02-29",
      alerts: 0,
      technician: "Luz",
      installation: "A",
      confirmed_by: "Ana",
    };
    const data = parseReportData("sheets", { rows: [row], sheet_count: null });
    const { Datos } = read(
      buildReportWorkbook(data, { ...filters, kind: "sheets" }, ""),
      { cellNF: true }
    ).Sheets;
    expect(Datos?.B2).toMatchObject({
      t: "n",
      w: localDay(row.day),
      z: "dd/mm/yyyy",
    });
    expect(Datos?.F2).toMatchObject({ t: "n", v: 0 });
    expect(Datos?.G2.v).toBe("Ana");
  });
  it("exporta todo el reporte aunque haya más de una página", () => {
    const rows = Array.from({ length: 43 }, (_, i) => ({
      warehouse: "Bodega principal",
      code: String(i),
      material: "Tubo " + i,
      unit: "m",
      balance: i,
    }));
    const data = parseReportData("inventory", { rows, sheet_count: null });
    const book = read(
      buildReportWorkbook(data, { ...filters, kind: "inventory" }, "")
    );
    expect(utils.sheet_to_json(book.Sheets.Datos!)).toHaveLength(43);
    expect(book.Sheets.Datos?.E44.v).toBe(42);
  });
});
