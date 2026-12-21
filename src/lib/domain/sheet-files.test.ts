import { expect, it, vi } from "vitest";
import {
  bogotaDate,
  validateFile,
  checkSignature,
  fileHash,
  sheetPath,
  thumbnailPath,
  scaleDimensions,
  registrationSchema,
  retryUpload,
  UploadError,
} from "./sheet-files";

const org = "04a1db2a-b87b-438a-a15f-8cc982ab0ef4";
const id = "0a8cc034-bebc-435e-815b-5a3ad750fac8";
const limit = 15 * 1024 * 1024;
it.each([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
])("acepta %s justo en el límite", (type) => {
  expect(validateFile({ name: "hoja", type, size: limit }, 15)).toBe(type);
});
it("reconoce HEIC si el teléfono no indica MIME", () => {
  expect(validateFile({ name: "IMG.HEIC", type: "", size: 45 }, 1)).toBe(
    "image/heic"
  );
});
it("rechaza MIME incompatible aunque tenga extensión PDF", () => {
  expect(() =>
    validateFile({ name: "x.pdf", type: "text/html", size: 30 }, 15)
  ).toThrow(/Formato/);
});
it.each([0, limit + 1])("rechaza tamaño %i", (size) => {
  expect(() =>
    validateFile({ name: "imagen.jpg", type: "image/jpeg", size }, 15)
  ).toThrow();
});
it("comprueba cabeceras y detecta archivos renombrados", () => {
  expect(
    checkSignature(new TextEncoder().encode("%PDF-1.4"), "application/pdf")
  ).toBe(true);
  expect(checkSignature(new TextEncoder().encode("prueba"), "image/jpeg")).toBe(
    false
  );
  expect(
    checkSignature(new TextEncoder().encode("RIFFabcdWEBP"), "image/webp")
  ).toBe(true);
  expect(
    checkSignature(new TextEncoder().encode("abcdfTypxxxx"), "image/heic")
  ).toBe(false);
  expect(
    checkSignature(new TextEncoder().encode("abcdftypheic"), "image/heic")
  ).toBe(true);
});
it("usa solo identificadores canónicos en las rutas", () => {
  expect(sheetPath(org, id, "image/jpeg")).toBe(
    org + "/" + id + "/original.jpg"
  );
  expect(sheetPath(org, id, "application/pdf")).toBe(
    org + "/" + id + "/original.pdf"
  );
  expect(thumbnailPath(org, id)).toBe(org + "/" + id + "/thumbnail.jpg");
  expect(() => sheetPath(org, "../otro", "application/pdf")).toThrow();
  expect(() => sheetPath("../org", id, "image/jpeg")).toThrow();
});
it("escala en ambas orientaciones sin ampliar fotos pequeñas", () => {
  expect(scaleDimensions(3000, 1800)).toEqual({ width: 2000, height: 1200 });
  expect(scaleDimensions(1800, 3000)).toEqual({ width: 1200, height: 2000 });
  expect(scaleDimensions(180, 300)).toEqual({ width: 180, height: 300 });
});
it("calcula SHA-256 de los bytes preparados", async () => {
  expect(await fileHash(new Blob(["abc"]))).toBe(
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});
it("usa la fecha de Bogotá incluso cerca de la medianoche UTC", () => {
  expect(bogotaDate(new Date("2026-08-02T02:00:00Z"))).toBe("2026-08-01");
});
const data = {
  id,
  technicianId: org,
  filename: "foto.png",
  mime: "image/jpeg",
  size: limit,
  hash: "a".repeat(64),
  allowDuplicate: false,
};
it("fecha e instalación son opcionales", () =>
  expect(registrationSchema(15).parse(data)).toEqual(data));
it.each([
  { hash: "f".repeat(63) },
  { hash: "x".repeat(64) },
  { size: limit + 1 },
  { mime: "image/svg+xml" },
  { date: "2025-02-29" },
  { allowDuplicate: "true" },
  { technicianId: "" },
])("el servidor rechaza %o", (change) => {
  expect(registrationSchema(15).safeParse({ ...data, ...change }).success).toBe(
    false
  );
});
it("un intento y tres reintentos con pausas crecientes", async () => {
  const run = vi.fn().mockRejectedValue(new UploadError("red", true));
  const sleep = vi.fn().mockResolvedValue(undefined);
  await expect(retryUpload(run, vi.fn(), sleep)).rejects.toThrow("red");
  expect(run).toHaveBeenCalledTimes(4);
  expect(sleep.mock.calls).toEqual([[1000], [2000], [4000]]);
});
it("sale al recuperar la conexión", async () => {
  const run = vi
    .fn()
    .mockRejectedValueOnce(new Error("red"))
    .mockResolvedValue("ok");
  expect(await retryUpload(run, vi.fn(), async () => {})).toBe("ok");
  expect(run).toHaveBeenCalledTimes(2);
});
it("un rechazo definitivo no se reintenta", async () => {
  const run = vi.fn().mockRejectedValue(new UploadError("formato"));
  await expect(retryUpload(run, vi.fn())).rejects.toThrow("formato");
  expect(run).toHaveBeenCalledOnce();
});
