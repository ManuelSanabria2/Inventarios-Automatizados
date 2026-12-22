import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";
vi.mock("@/lib/env.public", () => ({
  getPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "publicable",
  }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
});
it("consulta Auth con apikey y no devuelve su configuración", async () => {
  const request = vi
    .fn()
    .mockResolvedValue(Response.json({ name: "GoTrue", version: "privado" }));
  vi.stubGlobal("fetch", request);
  const response = await GET();
  expect(request).toHaveBeenCalledWith(
    "https://demo.supabase.co/auth/v1/health",
    expect.objectContaining({ headers: { apikey: "publicable" } })
  );
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("privado");
});
it("no expone detalles del proveedor al fallar", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("privado", { status: 403 }))
  );
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("privado");
});
