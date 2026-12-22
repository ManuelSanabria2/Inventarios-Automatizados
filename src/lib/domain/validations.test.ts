import { describe, expect, it, vi } from "vitest";
import { recommendedSettings as settings } from "../settings-schema";
import {
  validateSheet,
  type SheetValidationInput,
  type ValidationLine,
  type ValidationMaterial,
} from "./validations";
import type { MaterialRule } from "./rules-engine";

const hose: ValidationMaterial = {
  code: "MG-012",
  name: "Manguera 1/2",
  unit: "m",
  category: "Gas",
  max_reasonable_qty: null,
};
const tee: ValidationMaterial = {
  ...hose,
  code: "T",
  name: "Te",
  unit: "und",
  category: "Uniones",
};
const sheet = { id: "actual", file_hash: "abc", sheet_date: "2026-12-12" };
const technician = { id: "ana", full_name: "Ana María Pérez Gómez" };
const installation = { id: "obra", name: "Edificio Río", code: "OB-12" };
const other = {
  ...sheet,
  id: "otra",
  file_hash: "xyz",
  technician_id: "ana",
  installation_id: "obra",
  material_ids: ["m"],
};
const rule: MaterialRule = {
  id: "regla",
  name: "Manguera con te",
  mode: "min_fixed",
  value: 2,
  is_active: true,
  trigger_material_id: "t",
  trigger_category: null,
  required_material_id: "m",
  severity: "warning",
};
const line = (patch: Partial<ValidationLine> = {}): ValidationLine => ({
  id: "L1",
  line_no: 1,
  raw_text: "Manguera 1/2",
  material_id: "m",
  quantity: 2,
  unit: "m",
  match_score: 1,
  model_confidence: 1,
  legibility: "clear",
  flags: [],
  status: "ok",
  ...patch,
});
const second = line({ id: "L2", line_no: 2 });
const fitting = line({
  id: "T",
  line_no: 3,
  material_id: "t",
  unit: "und",
  raw_text: "Te",
});
const base: SheetValidationInput = {
  sheet,
  technician,
  installation,
  header: null,
  lines: [line()],
  materialsById: new Map([
    ["m", hose],
    ["t", tee],
  ]),
  balances: new Map([
    ["m", 100],
    ["t", 100],
  ]),
  history: new Map(),
  rules: [],
  existingSheets: [],
  settings,
};
function check(changes: Partial<SheetValidationInput> = {}) {
  return validateSheet({ ...base, ...changes });
}
function flags(
  patch: Partial<ValidationLine>,
  extra: Partial<SheetValidationInput> = {}
) {
  return check({ lines: [line(patch)], ...extra }).lineFlags.map((f) => f.code);
}
function duplicate(candidate: Partial<typeof other> = {}) {
  return check({ existingSheets: [{ ...other, ...candidate }] }).sheetAlerts;
}

describe("UNMATCHED_ITEM", () => {
  it("avisa cuando falta el material", () =>
    expect(flags({ material_id: null })).toContain("UNMATCHED_ITEM"));
  it("respeta el material corregido aunque el estado esté desactualizado", () =>
    expect(flags({ status: "unmatched" })).not.toContain("UNMATCHED_ITEM"));
  it("omite eliminadas sin resolver", () =>
    expect(flags({ status: "removed", material_id: null })).toEqual([]));
});

describe("LOW_MATCH_SCORE", () => {
  it.each([
    [null, false],
    [0.499, false],
    [0.5, true],
    [0.66, true],
    [0.849, true],
    [0.85, false],
    [1, false],
  ] as const)("puntaje %s", (match_score, expected) => {
    expect(flags({ match_score }).includes("LOW_MATCH_SCORE")).toBe(expected);
  });
  it("usa los umbrales de la empresa", () =>
    expect(
      flags(
        { match_score: 0.92 },
        { settings: { ...settings, match_auto_threshold: 0.95 } }
      )
    ).toEqual(["LOW_MATCH_SCORE"]));
});

describe("DIMENSION_MISMATCH", () => {
  it("conserva la marca anterior aunque no se haya asignado", () =>
    expect(
      flags({ flags: ["DIMENSION_MISMATCH"], material_id: null })
    ).toContain("DIMENSION_MISMATCH"));
  it("recalcula al cambiar material sin duplicar marcas", () =>
    expect(
      flags({ raw_text: "Manguera 3/4", flags: ["DIMENSION_MISMATCH"] })
    ).toEqual(["DIMENSION_MISMATCH"]));
  it("detecta calibre distinto sin marca previa", () =>
    expect(flags({ raw_text: "Manguera 3/4" })).toEqual([
      "DIMENSION_MISMATCH",
    ]));
  it.each(["Manguera", "MG-012", "Manguera ½", "MG-012 1/2 pulg"])(
    "respeta medidas compatibles o desconocidas en %s",
    (raw_text) => expect(flags({ raw_text })).toEqual([])
  );
});

describe("LOW_MODEL_CONFIDENCE", () => {
  it.each([
    [0.69, "clear", true],
    [0.7, "clear", false],
    [0.99, "partial", true],
    [1, "illegible", true],
    [null, null, false],
    [0.1, "partial", true],
  ] as const)(
    "confianza %s, lectura %s",
    (model_confidence, legibility, expected) => {
      expect(flags({ model_confidence, legibility })).toEqual(
        expected ? ["LOW_MODEL_CONFIDENCE"] : []
      );
    }
  );
  it("respeta el umbral personalizado", () =>
    expect(
      flags(
        { model_confidence: 0.7 },
        { settings: { ...settings, low_confidence_threshold: 0.8 } }
      )
    ).toEqual(["LOW_MODEL_CONFIDENCE"]));
});

describe("QUANTITY_INVALID", () => {
  it.each([null, NaN, Infinity, -Infinity, 0, -0.001])(
    "rechaza %s",
    (quantity) => expect(flags({ quantity })).toEqual(["QUANTITY_INVALID"])
  );
  it("rechaza texto ajeno al contrato sin coerción", () => {
    // @ts-expect-error Una cantidad manipulada puede llegar desde un formulario sin validar.
    expect(flags({ quantity: "dos" })).toEqual(["QUANTITY_INVALID"]);
  });
  it("acepta una milésima", () =>
    expect(flags({ quantity: 0.001 })).toEqual([]));
});

describe("QUANTITY_NOT_INTEGER", () => {
  it.each(["und", "par", "caja", "rollo", "UND"])("decimal para %s", (unit) => {
    expect(
      flags(
        { quantity: 1.001, unit },
        { materialsById: new Map([["m", { ...hose, unit }]]) }
      )
    ).toEqual(["QUANTITY_NOT_INTEGER"]);
  });
  it("permite fracciones de metro", () =>
    expect(flags({ quantity: 0.2 })).toEqual([]));
  it("no avisa si es entero", () =>
    expect(flags({ material_id: "t", unit: "und", quantity: 1 })).toEqual([]));
  it("usa la unidad del catálogo aunque el usuario haya escrito otra", () =>
    expect(flags({ material_id: "t", unit: "m", quantity: 0.5 })).toEqual([
      "QUANTITY_NOT_INTEGER",
      "UNIT_MISMATCH",
    ]));
});

describe("QUANTITY_OUTLIER", () => {
  const history = new Map([["m", Object.freeze([11, 1, 1, 1, 1])]]);
  // Rango 3,6. P90 = 1 + 0,6 × 10 = 7. Factor 2.
  it.each([
    [13.999, false],
    [14, false],
    [14.001, true],
  ] as const)(
    "interpola en el mínimo de muestras con %s",
    (quantity, expected) => {
      expect(
        flags({ quantity }, { history }).includes("QUANTITY_OUTLIER")
      ).toBe(expected);
    }
  );
  it("respeta la igualdad decimal del percentil sin ocultar una milésima de exceso", () => {
    const history = new Map([["m", [0.001, 0.001, 0.001, 0.001, 0.141]]]);
    expect(flags({ quantity: 0.17 }, { history })).toEqual([]);
    expect(flags({ quantity: 0.171 }, { history })).toEqual([
      "QUANTITY_OUTLIER",
    ]);
  });
  it("ignora una muestra de menos y consumos inválidos", () =>
    expect(
      flags(
        { quantity: 90 },
        { history: new Map([["m", [1, 1, 1, 1, NaN, 0, -1]]]) }
      )
    ).toEqual([]));
  it("respeta factor y mínimo de una muestra", () =>
    expect(
      flags(
        { quantity: 3.001 },
        {
          history: new Map([["m", [2]]]),
          settings: {
            ...settings,
            outlier_factor: 1.5,
            outlier_min_samples: 1,
          },
        }
      )
    ).toEqual(["QUANTITY_OUTLIER"]));
  it.each([
    [2, false],
    [2.001, true],
  ] as const)(
    "máximo de catálogo sin histórico con %s",
    (quantity, expected) => {
      expect(
        flags(
          { quantity },
          {
            materialsById: new Map([["m", { ...hose, max_reasonable_qty: 2 }]]),
          }
        ).includes("QUANTITY_OUTLIER")
      ).toBe(expected);
    }
  );
  it("una marca aunque se superen ambos límites", () =>
    expect(
      flags(
        { quantity: 16 },
        {
          history,
          materialsById: new Map([["m", { ...hose, max_reasonable_qty: 2 }]]),
        }
      )
    ).toEqual(["QUANTITY_OUTLIER"]));
});

describe("UNIT_MISMATCH", () => {
  it("indica ambas unidades", () =>
    expect(check({ lines: [line({ unit: "kg" })] }).lineFlags[0]).toMatchObject(
      { code: "UNIT_MISMATCH", message: expect.stringContaining("kg") }
    ));
  it.each([" M ", null, " "])("ignora equivalentes o ausentes %s", (unit) =>
    expect(flags({ unit })).toEqual([])
  );
});

describe("DUPLICATE_LINE", () => {
  it("marca ambas aunque falte cantidad", () => {
    const found = check({
      lines: [line({ quantity: null }), second],
    }).lineFlags.filter((f) => f.code === "DUPLICATE_LINE");
    expect(found.map((f) => f.lineId)).toEqual(["L1", "L2"]);
  });
  it("no duplica materiales distintos", () =>
    expect(check({ lines: [line(), fitting] }).lineFlags).toEqual([]));
  it("ignora eliminadas", () =>
    expect(
      check({ lines: [line(), { ...second, status: "removed" }] }).lineFlags
    ).toEqual([]));
  it("dos líneas sin material no son un duplicado", () =>
    expect(
      check({
        lines: [line({ material_id: null }), { ...second, material_id: null }],
      }).summary
    ).toEqual({ errors: 2, warnings: 0 }));
});

describe("EXCEEDS_TECHNICIAN_STOCK", () => {
  it("marca todas las líneas si solo la suma excede el saldo", () => {
    const result = check({
      lines: [line(), second],
      balances: new Map([["m", 3]]),
    });
    expect(
      result.lineFlags
        .filter((f) => f.code === "EXCEEDS_TECHNICIAN_STOCK")
        .map((f) => f.lineId)
    ).toEqual(["L1", "L2"]);
    expect(result.summary).toEqual({ errors: 2, warnings: 2 });
  });
  it("acepta igualdad exacta incluso con 0,1 más 0,2", () => {
    expect(
      check({
        lines: [line({ quantity: 0.1 }), { ...second, quantity: 0.2 }],
        balances: new Map([["m", 0.3]]),
      }).summary.errors
    ).toBe(0);
  });
  it("sin movimientos el saldo es cero", () =>
    expect(flags({ quantity: 0.001 }, { balances: new Map() })).toEqual([
      "EXCEEDS_TECHNICIAN_STOCK",
    ]));
  it("ignora eliminadas y no permite compensar con cantidades inválidas", () => {
    const result = check({
      lines: [
        line(),
        { ...second, quantity: -5 },
        line({ id: "L3", status: "removed" }),
      ],
      balances: new Map([["m", 1]]),
    });
    expect(
      result.lineFlags.filter((f) => f.code === "EXCEEDS_TECHNICIAN_STOCK")
    ).toHaveLength(2);
  });
  it("separa saldos por material", () =>
    expect(
      check({
        lines: [line(), fitting],
        balances: new Map([
          ["m", 2],
          ["t", 2],
        ]),
      }).lineFlags
    ).toEqual([]));
});

describe("DUPLICATE_SHEET", () => {
  it("el hash basta aun con otros metadatos", () =>
    expect(
      duplicate({ file_hash: "abc", technician_id: "otro", material_ids: [] })
    ).toMatchObject([
      { code: "DUPLICATE_SHEET", details: [{ reason: "hash" }] },
    ]));
  it("la propia hoja no es candidata", () =>
    expect(duplicate({ id: sheet.id, file_hash: sheet.file_hash })).toEqual(
      []
    ));
  it.each(["technician_id", "installation_id", "sheet_date"])(
    "descarta si cambia %s",
    (field) => expect(duplicate({ [field]: "distinto" })).toEqual([])
  );
  it("acepta el 80 % exacto sin contar repetidos, nulos o eliminados", () => {
    const lines = ["a", "b", "c", "d", "d", null].map((material_id, i) =>
      line({ material_id, id: String(i) })
    );
    lines.push(line({ material_id: "ignorado", status: "removed" }));
    const result = check({
      lines,
      existingSheets: [
        { ...other, material_ids: ["a", "b", "c", "d", "e", "e"] },
      ],
    });
    expect(result.sheetAlerts).toMatchObject([
      { code: "DUPLICATE_SHEET", details: [{ similarity: 0.8 }] },
    ]);
  });
  it("usa la unión completa, incluyendo materiales exclusivos de la hoja actual", () =>
    expect(
      check({ lines: [line(), fitting], existingSheets: [other] }).sheetAlerts
    ).toEqual([]));
  it("dos conjuntos vacíos no bastan", () =>
    expect(
      check({ lines: [], existingSheets: [{ ...other, material_ids: [] }] })
        .sheetAlerts
    ).toEqual([]));
  it("compara dos hojas sin instalación pero exige una fecha conocida", () => {
    const result = check({
      installation: null,
      existingSheets: [{ ...other, installation_id: null }],
    });
    expect(result.sheetAlerts[0]?.code).toBe("DUPLICATE_SHEET");
    expect(
      check({
        sheet: { ...sheet, sheet_date: null },
        existingSheets: [{ ...other, sheet_date: null }],
      }).sheetAlerts
    ).toEqual([]);
  });
  it("agrupa las coincidencias en una sola alerta y ordena por id", () => {
    const result = check({
      existingSheets: [
        other,
        { ...other, id: "alfa", file_hash: sheet.file_hash },
      ],
    });
    expect(result.summary.warnings).toBe(1);
    expect(result.sheetAlerts[0]?.details).toMatchObject([
      { sheetId: "alfa" },
      { sheetId: "otra" },
    ]);
  });
});

describe("HEADER_MISMATCH", () => {
  const header = (
    technician_name: string | null,
    installation_reference: string | null
  ) =>
    check({ header: { technician_name, installation_reference } }).sheetAlerts;
  it("informa ambas discrepancias en una alerta", () =>
    expect(header("Otra", "OB-13")).toMatchObject([
      {
        code: "HEADER_MISMATCH",
        details: [{ field: "technician" }, { field: "installation" }],
      },
    ]));
  it.each([
    "Ana",
    " Ana  Maria ",
    "ANA MARÍA PÉREZ",
    "Ana María Gómez",
    "Ana María Pérez Gómez",
  ])("tolera apellidos ausentes y tildes en %s", (name) =>
    expect(header(name, "ob 12")).toEqual([])
  );
  it("no acepta un apellido distinto ni el orden invertido", () => {
    expect(header("Ana Torres", null)).toHaveLength(1);
    expect(header("Gómez Ana", null)).toHaveLength(1);
  });
  it("no acepta prefijos parciales de palabra", () =>
    expect(header("An", "Edificio Río")[0]?.code).toBe("HEADER_MISMATCH"));
  it("acepta el nombre de instalación", () =>
    expect(header(null, "edificio rio")).toEqual([]));
  it("ignora campos vacíos y encabezado nulo", () => {
    expect(header(" ", null)).toEqual([]);
    expect(check({ header: null }).sheetAlerts).toEqual([]);
  });
  it("no inventa discrepancia sin instalación elegida", () =>
    expect(
      check({
        installation: null,
        header: { technician_name: null, installation_reference: "obra" },
      }).sheetAlerts
    ).toEqual([]));
});

describe("RULE_MISSING_DEPENDENCY", () => {
  it("respeta el mensaje, severidad y faltante por regla", () => {
    const result = check({
      lines: [fitting],
      rules: [{ ...rule, message: "Revisar manguera", severity: "error" }],
    });
    expect(result.sheetAlerts).toMatchObject([
      {
        code: "RULE_MISSING_DEPENDENCY",
        severity: "error",
        message: "Revisar manguera",
        details: { ruleId: "regla", missingQuantity: 2 },
      },
    ]);
    expect(result.requiresAcknowledgement).toBe(true);
    expect(result.canConfirm).toBe(true);
  });
  it("acepta el mínimo exacto", () =>
    expect(
      check({ lines: [fitting, line()], rules: [rule] }).sheetAlerts
    ).toEqual([]));
  it("ignora disparadores eliminados", () =>
    expect(
      check({ lines: [{ ...fitting, status: "removed" }], rules: [rule] })
        .sheetAlerts
    ).toEqual([]));
  it("advertencias de categoría no requieren reconocimiento", () => {
    const result = check({
      lines: [fitting],
      rules: [
        { ...rule, is_active: false },
        { ...rule, trigger_material_id: null, trigger_category: "Uniones" },
      ],
    });
    expect(result.summary).toEqual({ errors: 0, warnings: 1 });
    expect(result.requiresAcknowledgement).toBe(false);
  });
});

describe("contrato, orden y pureza", () => {
  it.each([{ lines: [] }, { lines: [line()] }])(
    "sin marcas en hoja vacía o correcta %#",
    ({ lines }) => {
      expect(check({ lines })).toEqual({
        lineFlags: [],
        sheetAlerts: [],
        summary: { errors: 0, warnings: 0 },
        canConfirm: true,
        requiresAcknowledgement: false,
      });
    }
  );
  it("ordena por número de línea, errores primero y luego por código", () => {
    const a = line({
      id: "z",
      quantity: 0,
      material_id: null,
      match_score: 0.5,
      legibility: "partial",
      flags: ["DIMENSION_MISMATCH"],
    });
    const b = { ...second, quantity: null, id: "a" };
    const result = check({
      lines: [b, a],
      existingSheets: [other],
      header: { technician_name: "Otro", installation_reference: null },
    });
    expect(result.lineFlags.map((f) => [f.lineId, f.code])).toEqual([
      ["z", "QUANTITY_INVALID"],
      ["z", "UNMATCHED_ITEM"],
      ["z", "DIMENSION_MISMATCH"],
      ["z", "LOW_MATCH_SCORE"],
      ["z", "LOW_MODEL_CONFIDENCE"],
      ["a", "QUANTITY_INVALID"],
    ]);
    expect(result.sheetAlerts.map((a) => a.code)).toEqual([
      "DUPLICATE_SHEET",
      "HEADER_MISMATCH",
    ]);
    expect(result.summary).toEqual({ errors: 3, warnings: 5 });
    expect(result.canConfirm).toBe(true);
    expect(result.requiresAcknowledgement).toBe(true);
  });
  it("la misma entrada no se altera ni depende de reloj, red u orden de llegada", () => {
    const input = {
      ...base,
      lines: [fitting, second, line()],
      history: new Map([["m", [5, 1, 4, 3, 2]]]),
      rules: [
        { ...rule, value: 5 },
        { ...rule, id: "a", value: 6 },
      ],
      existingSheets: [other],
    };
    const copy = structuredClone(input);
    const blocked = () => {
      throw new Error("Acceso externo");
    };
    const clock = vi.fn(blocked);
    const network = vi.fn(blocked);
    const timer = vi.spyOn(performance, "now").mockImplementation(blocked);
    vi.stubGlobal("Date", Object.assign(clock, { now: clock }));
    vi.stubGlobal("fetch", network);
    try {
      const first = validateSheet(input);
      const again = validateSheet({
        ...input,
        lines: input.lines.toReversed(),
        rules: input.rules.toReversed(),
      });
      expect(again).toEqual(first);
      expect(input).toEqual(copy);
      expect(clock).not.toHaveBeenCalled();
      expect(network).not.toHaveBeenCalled();
    } finally {
      timer.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
