import { createHash } from "node:crypto";
import { beforeEach, it, expect, vi } from "vitest";
import { registerSheet, registerReplacement } from "./actions";
const { requireUser, info, from, rpc } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  info: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireUser }));
vi.mock("@/lib/env.public", () => ({
  getPublicEnv: () => ({ MAX_UPLOAD_MB: 15 }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ storage: { from }, rpc }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const orgId = "0a8cc034-bebc-435e-815b-5a3ad750fac8";
const id = "04a1db2a-b87b-438a-a15f-8cc982ab0ef4";
const bytes = new Uint8Array(4000);
bytes.set([255, 216, 255]);
const download = vi.fn();
const input = {
  id,
  technicianId: "04a1db2a-b87b-438a-a15f-8cc982ab0ef7",
  filename: "obra.png",
  size: 4000,
  mime: "image/jpeg",
  hash: createHash("sha256").update(bytes).digest("hex"),
  allowDuplicate: false,
};
beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ orgId });
  from.mockReturnValue({ info, download });
  download.mockResolvedValue({
    data: new Blob([bytes], { type: "image/jpeg" }),
    error: null,
  });
  info.mockResolvedValue({
    data: { size: 4000, contentType: "image/jpeg" },
    error: null,
  });
  rpc.mockResolvedValue({ data: { id, duplicate: false }, error: null });
});
it("consulta el objeto de la sesión e ignora ubicación, usuario y estado enviados", async () => {
  const result = await registerSheet({
    ...input,
    org_id: "otro",
    storage_path: "otro/archivo",
    created_by: "otro",
    status: "confirmed",
  });
  expect(requireUser).toHaveBeenCalledOnce();
  expect(result.ok).toBe(true);
  expect(from).toHaveBeenCalledWith("sheet-files");
  expect(info).toHaveBeenCalledWith(orgId + "/" + id + "/original.jpg");
  expect(rpc).toHaveBeenCalledWith("register_uploaded_sheet", {
    p_id: id,
    p_technician: input.technicianId,
    p_filename: "obra.png",
    p_size: 4000,
    p_mime: "image/jpeg",
    p_hash: input.hash,
    p_allow_duplicate: false,
  });
});
it.each([
  null,
  { size: 4001, contentType: "image/jpeg" },
  { size: 4000, contentType: "text/plain" },
])("bloquea archivo inexistente o distinto %o", async (data) => {
  info.mockResolvedValue({
    data,
    error: data ? null : { message: "Not found" },
  });
  expect((await registerSheet(input)).ok).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});
it("un hash inválido no llega a Storage", async () => {
  expect((await registerSheet({ ...input, hash: "bad" })).ok).toBe(false);
  expect(info).not.toHaveBeenCalled();
});
it("informa el duplicado detectado al registrar", async () => {
  rpc.mockResolvedValue({ data: { id: orgId, duplicate: true }, error: null });
  expect(await registerSheet(input)).toMatchObject({
    ok: true,
    data: { id: orgId, duplicate: true },
  });
});

it("el reemplazo toma el encabezado de la base y comprueba el nuevo objeto", async () => {
  const previous = crypto.randomUUID();
  expect(
    (await registerReplacement({ ...input, previous, version: 3 })).ok
  ).toBe(true);
  expect(rpc).toHaveBeenCalledWith("replace_uploaded_sheet", {
    p_previous: previous,
    p_version: 3,
    p_id: id,
    p_filename: input.filename,
    p_size: 4000,
    p_mime: input.mime,
    p_hash: input.hash,
    p_allow_duplicate: false,
  });
});
it("una subida fallida no solicita descartar el original", async () => {
  info.mockResolvedValue({ error: { message: "Falló" } });
  expect(
    (
      await registerReplacement({
        ...input,
        previous: crypto.randomUUID(),
        version: 0,
      })
    ).ok
  ).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});

it("rechaza un tipo falso aunque coincidan tamaño, MIME declarado y hash", async () => {
  const fake = new Uint8Array(4000);
  download.mockResolvedValue({
    data: new Blob([fake], { type: "image/jpeg" }),
    error: null,
  });
  expect(
    (
      await registerSheet({
        ...input,
        hash: createHash("sha256").update(fake).digest("hex"),
      })
    ).ok
  ).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});
it("bloquea un original mayor al límite antes de descargarlo", async () => {
  expect((await registerSheet({ ...input, size: 15728641 })).ok).toBe(false);
  expect(download).not.toHaveBeenCalled();
});
it("rechaza un hash válido que no coincide con el objeto", async () => {
  expect((await registerSheet({ ...input, hash: "a".repeat(64) })).ok).toBe(
    false
  );
  expect(rpc).not.toHaveBeenCalled();
});
