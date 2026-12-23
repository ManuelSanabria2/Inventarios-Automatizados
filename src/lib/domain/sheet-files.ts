import { z } from "zod";

export const signedUrlSeconds = 300;
export const bucket = "sheet-files";
export const allowedTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
] as const;
export type FileType = (typeof allowedTypes)[number];
export const accept = [
  ...allowedTypes,
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".pdf",
].join(",");
const typesByExtension: Record<string, FileType> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  pdf: "application/pdf",
};
export const storedType = z.enum(["image/jpeg", "application/pdf"]);
export const hashSchema = z.string().regex(/^[0-9a-f]{64}$/);
export const sheetFields = z.object({
  technicianId: z.uuid(),
  installationId: z.uuid().optional(),
  date: z.iso.date().optional(),
});
export function registrationSchema(maxMb: number) {
  return sheetFields.extend({
    id: z.uuid(),
    filename: z.string().trim().min(1).max(512),
    mime: storedType,
    size: z
      .number()
      .int()
      .positive()
      .max(maxMb * 1024 * 1024),
    hash: hashSchema,
    allowDuplicate: z.boolean(),
  });
}
export type Registration = z.infer<ReturnType<typeof registrationSchema>>;

export function validateFile(
  file: Pick<File, "type" | "name" | "size">,
  maxMb: number
): FileType {
  if (!file.size) throw new UploadError("El archivo está vacío.");
  if (file.size > maxMb * 1024 * 1024)
    throw new UploadError("El archivo supera el máximo de " + maxMb + " MB.");
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = file.type.toLowerCase();
  const result = z
    .enum(allowedTypes)
    .safeParse(
      !type || type === "application/octet-stream"
        ? typesByExtension[extension]
        : type
    );
  if (!result.success)
    throw new UploadError(
      "Formato no permitido. Usa JPEG, PNG, WebP, HEIC o PDF."
    );
  return result.data;
}

export function checkSignature(bytes: Uint8Array, type: FileType) {
  const ascii = String.fromCharCode(...bytes.slice(0, 64));
  switch (type) {
    case "image/jpeg":
      return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    case "image/png":
      return ascii.startsWith("\x89PNG\r\n\x1a\n");
    case "image/webp":
      return ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP";
    case "image/heic":
      return (
        ascii.slice(4, 8) === "ftyp" &&
        /heic|heix|hevc|hevx|mif1/.test(ascii.slice(8))
      );
    case "application/pdf":
      return ascii.startsWith("%PDF-");
  }
}

export function sheetPath(
  orgId: string,
  sheetId: string,
  mime: Registration["mime"]
) {
  const base =
    z.uuid().parse(orgId) + "/" + z.uuid().parse(sheetId) + "/original.";
  return base + (storedType.parse(mime) === "application/pdf" ? "pdf" : "jpg");
}
export function thumbnailPath(orgId: string, sheetId: string) {
  return (
    z.uuid().parse(orgId) + "/" + z.uuid().parse(sheetId) + "/thumbnail.jpg"
  );
}

export function scaleDimensions(width: number, height: number, max = 2000) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
export async function fileHash(blob: Blob) {
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0")
  ).join("");
}
export function bogotaDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"]
    .map((key) => parts.find((part) => part.type === key)?.value)
    .join("-");
}
export class UploadError extends Error {
  constructor(
    message: string,
    readonly retryable = false
  ) {
    super(message);
  }
}
export async function retryUpload<T>(
  operation: () => Promise<T>,
  onRetry: (attempt: number) => void,
  wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === 3 || (error instanceof UploadError && !error.retryable))
        throw error;
      onRetry(attempt + 1);
      await wait(1000 * 2 ** attempt);
    }
  }
}
