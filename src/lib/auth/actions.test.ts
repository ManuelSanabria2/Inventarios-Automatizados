import { beforeEach, expect, test, vi } from "vitest";

const { redirect, rpc } = vi.hoisted(() => ({
  redirect: vi.fn((to: string) => {
    throw new Error("REDIRECT " + to);
  }),
  rpc: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
    },
    rpc,
  }),
}));

import { login, resetPassword } from "./actions";

function form() {
  const data = new FormData();
  data.set("email", "prueba@example.com");
  data.set("password", "clave-de-prueba");
  return data;
}

beforeEach(() => vi.clearAllMocks());

test.each([
  ["sin empresa", null, "/onboarding"],
  ["con empresa", "org-1", "/dashboard"],
])("el acceso %s redirige directo a su destino", async (_, orgId, to) => {
  rpc.mockResolvedValue({ data: orgId, error: null });
  await expect(login(form())).rejects.toThrow("REDIRECT " + to);
  await expect(resetPassword(form())).rejects.toThrow("REDIRECT " + to);
});
