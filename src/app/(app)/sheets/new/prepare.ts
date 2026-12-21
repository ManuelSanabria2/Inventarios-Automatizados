import {
  validateFile,
  checkSignature,
  scaleDimensions,
  fileHash,
  type FileType,
} from "@/lib/domain/sheet-files";

function jpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (data) =>
        data
          ? resolve(data)
          : reject(new Error("No se pudo comprimir la foto.")),
      "image/jpeg",
      0.8
    )
  );
}
function canvasFor(width: number, height: number, limit: number) {
  const size = scaleDimensions(width, height, limit);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  return canvas;
}
function draw(source: ImageBitmap | HTMLCanvasElement, max: number) {
  const canvas = canvasFor(source.width, source.height, max);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo preparar la imagen.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
async function bitmapFor(file: File, type: FileType) {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (type === "image/heic") {
      const { heicTo } = await import("heic-to");
      return heicTo({ blob: file, type: "bitmap" });
    }
    throw new Error("No se pudo leer la imagen. Prueba con otra foto.");
  }
}

async function pdfPreview(file: File) {
  const pdf = await import("pdfjs-dist");
  if (!pdf.GlobalWorkerOptions.workerPort) {
    pdf.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" }
    );
  }
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  try {
    const document = await task.promise;
    const page = await document.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: 240 / Math.max(base.width, base.height),
    });
    const canvas = canvasFor(viewport.width, viewport.height, 240);
    await page.render({ canvas, viewport }).promise;
    return await jpeg(canvas);
  } finally {
    await task.destroy();
  }
}

export async function prepare(file: File, maxMb: number) {
  const type = validateFile(file, maxMb);
  if (
    !checkSignature(new Uint8Array(await file.slice(0, 64).arrayBuffer()), type)
  )
    throw new Error("El contenido no corresponde al tipo de archivo indicado.");
  if (!globalThis.crypto?.subtle)
    throw new Error("Abre la aplicación con HTTPS para subir archivos.");
  let body: Blob;
  let thumbnail: Blob | null;
  if (type === "application/pdf") {
    body = file;
    // Los PDF protegidos o no compatibles conservan el documento sin modificar.
    thumbnail = await pdfPreview(file).catch(() => null);
  } else {
    const bitmap = await bitmapFor(file, type);
    try {
      const canvas = draw(bitmap, 2000);
      body = await jpeg(canvas);
      thumbnail = await jpeg(draw(canvas, 240));
    } finally {
      bitmap.close();
    }
  }
  if (body.size > maxMb * 1024 * 1024)
    throw new Error("La foto comprimida supera el máximo de " + maxMb + " MB.");
  return {
    body,
    thumbnail,
    hash: await fileHash(body),
    mime:
      type === "application/pdf"
        ? ("application/pdf" as const)
        : ("image/jpeg" as const),
  };
}
export type Prepared = Awaited<ReturnType<typeof prepare>>;
