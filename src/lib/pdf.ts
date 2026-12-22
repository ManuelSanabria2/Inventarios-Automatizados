export async function pdfClient() {
  const pdf = await import("pdfjs-dist");
  if (!pdf.GlobalWorkerOptions.workerPort) {
    pdf.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" }
    );
  }
  return pdf;
}
