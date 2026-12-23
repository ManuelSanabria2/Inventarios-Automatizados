import { it, expect } from "vitest";
import { readingFailure, readingMessages } from "./reading-messages";

it("muestra la misma ayuda al recibir un código o un mensaje conocido", () => {
  for (const [code, message] of Object.entries(readingMessages)) {
    expect(readingFailure(code)).toBe(message);
    expect(readingFailure(message)).toBe(message);
  }
});
it("oculta detalles internos de la extracción", () => {
  for (const value of [
    null,
    "__proto__",
    "AI_UNKNOWN",
    "Error 503: detalle privado",
  ])
    expect(readingFailure(value)).toContain("Vuelve a intentarlo");
});
