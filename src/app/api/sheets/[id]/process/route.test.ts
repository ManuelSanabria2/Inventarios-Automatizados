import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST, maxDuration } from "./route";
import { ExtractionError } from "@/lib/ai/gemini-client";

const mock = vi.hoisted(() => ({
  user: vi.fn(),
  db: vi.fn(),
  extract: vi.fn(),
  after: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: mock.user }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mock.db }));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ MAX_UPLOAD_MB: 15, GEMINI_MODEL: "modelo" }),
}));
vi.mock("next/server", () => ({ after: mock.after }));
vi.mock("@/lib/ai/gemini-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/gemini-client")>()),
  extractSheet: mock.extract,
}));

const orgId = crypto.randomUUID();
const id = crypto.randomUUID();
const bytes = Buffer.from("%PDF-1.5");
const item = {
  outcome: "STARTED",
  started_at: "2026-02-10T00:00:00.000123Z",
  storage_path: orgId + "/" + id + "/original.pdf",
  mime_type: "application/pdf",
  file_size: bytes.length,
  file_hash: createHash("sha256").update(bytes).digest("hex"),
};
const result = {
  header: {},
  lines: [{ description: "privado", quantity_text: "2" }],
  sheet_quality: {},
};
const post = () =>
  POST(
    new Request("https://example.org/api/sheets/" + id + "/process", {
      method: "POST",
    }),
    { params: Promise.resolve({ id }) }
  );
const runTask = () => mock.after.mock.calls[0]?.[0]();
const single = vi.fn();
const download = vi.fn();
const save = vi.fn();
const context = vi.fn();
const material = {
  id: crypto.randomUUID(),
  code: "privado",
  name: "Manguera",
  unit: "m",
  is_active: true,
};
const rpc = vi.fn();
const update = vi.fn();
const eq = vi.fn();
const fail = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  mock.user.mockResolvedValue({ orgId });
  single.mockResolvedValue({ data: item });
  download.mockResolvedValue({
    data: new Blob([bytes], { type: item.mime_type }),
  });
  context.mockResolvedValue({
    data: {
      settings: { match_auto_threshold: 0.85, match_review_threshold: 0.5 },
      materials: [material],
      hits: [[]],
    },
  });
  rpc.mockImplementation((name: string) => ({
    single,
    abortSignal: name === "sheet_matching_context" ? context : save,
  }));
  save.mockResolvedValue({ data: true, error: null });
  const query = { eq, abortSignal: fail };
  eq.mockReturnValue(query);
  update.mockReturnValue(query);
  fail.mockResolvedValue({ error: null });
  mock.db.mockResolvedValue({
    rpc,
    storage: { from: () => ({ download }) },
    from: () => ({ update }),
  });
  mock.extract.mockResolvedValue(result);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

it("dos solicitudes simultáneas reservan una sola lectura y devuelven 202 y 409", async () => {
  let taken = false;
  single.mockImplementation(async () => {
    const data = taken ? { outcome: "CONFLICT" } : item;
    taken = true;
    return { data };
  });
  const responses = await Promise.all([post(), post()]);
  expect(responses.map((r) => r.status).sort()).toEqual([202, 409]);
  expect(mock.user).toHaveBeenCalledTimes(2);
  expect(rpc).toHaveBeenCalledWith("start_sheet_extraction", {
    p_id: id,
    p_model: "modelo",
  });
  expect(mock.after).toHaveBeenCalledOnce();
  await runTask();
  expect(maxDuration).toBeGreaterThan(50);
  expect(mock.extract).toHaveBeenCalledOnce();
  expect(mock.extract).toHaveBeenCalledWith({
    bytes: new Uint8Array(bytes),
    mimeType: item.mime_type,
  });
  expect(rpc).toHaveBeenCalledWith("finish_sheet_extraction", {
    p_id: id,
    p_started_at: item.started_at,
    p_result: {
      ...result,
      lines: [
        {
          ...result.lines[0],
          match: expect.objectContaining({
            materialId: material.id,
            status: "ok",
            method: "code",
            score: 1,
          }),
        },
      ],
    },
  });
  expect(rpc).toHaveBeenCalledWith("sheet_matching_context", {
    p_id: id,
    p_started_at: item.started_at,
    p_texts: ["privado"],
    p_codes: ["privado"],
  });
  expect(update).not.toHaveBeenCalled();
});
it.each([
  ["NOT_FOUND", 404],
  ["RATE_LIMIT", 429],
  ["CONFLICT", 409],
])("no descarga ni procesa si la RPC devuelve %s", async (outcome, status) => {
  single.mockResolvedValue({ data: { outcome } });
  const response = await post();
  expect(response.status).toBe(status);
  expect(mock.after).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
  expect(mock.extract).not.toHaveBeenCalled();
});
it.each([
  "AI_TIMEOUT",
  "AI_INVALID_RESPONSE",
  "AI_QUOTA",
  "AI_UNAVAILABLE",
] as const)("cierra el intento con %s y mensaje seguro", async (code) => {
  const error = new ExtractionError(code);
  mock.extract.mockRejectedValue(error);
  await post();
  await runTask();
  expect(update).toHaveBeenCalledWith({
    status: "failed",
    extraction_error: error.message,
    extraction_finished_at: expect.any(String),
  });
  expect(eq).toHaveBeenCalledWith("extraction_started_at", item.started_at);
  expect(eq).toHaveBeenCalledWith("org_id", orgId);
  expect(eq).toHaveBeenCalledWith("status", "processing");
  expect(console.error).toHaveBeenCalledWith({ code, ms: expect.any(Number) });
  expect(save).not.toHaveBeenCalled();
});
it("rechaza un objeto cambiado sin enviarlo al modelo", async () => {
  single.mockResolvedValue({ data: { ...item, file_hash: "0".repeat(64) } });
  await post();
  await runTask();
  expect(mock.extract).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ status: "failed" })
  );
});
it("si falla la persistencia reintenta marcar failed sin registrar el contenido", async () => {
  save.mockResolvedValue({ error: { message: "privado" } });
  fail.mockResolvedValueOnce({ error: { message: "privado" } });
  await post();
  await runTask();
  expect(update).toHaveBeenCalledTimes(2);
  expect(console.error).toHaveBeenCalledWith({
    code: "SAVE_FAILED",
    ms: expect.any(Number),
  });
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
    "privado"
  );
});

it("no publica una hoja parcialmente resuelta si falla el catálogo", async () => {
  context.mockResolvedValue({ data: null, error: { message: "privado" } });
  await post();
  await runTask();
  expect(save).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ status: "failed" })
  );
  expect(console.error).toHaveBeenCalledWith({
    code: "MATCH_FAILED",
    ms: expect.any(Number),
  });
});
