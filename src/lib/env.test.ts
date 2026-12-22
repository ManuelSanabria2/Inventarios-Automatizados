import { describe, expect, it, vi } from "vitest";
import { parsePublicEnv } from "./env.public";

vi.mock("server-only", () => ({}));

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-placeholder",
  MAX_UPLOAD_MB: undefined,
};

describe("env validation", () => {
  it("applies default MAX_UPLOAD_MB when omitted", () => {
    const env = parsePublicEnv(validPublic);
    expect(env.MAX_UPLOAD_MB).toBe(15);
  });

  it("names missing public variables clearly", () => {
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
        MAX_UPLOAD_MB: undefined,
      })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("validates server variables and applies default GEMINI_MODEL", async () => {
    const { parseServerEnv } = await import("./env");
    const env = parseServerEnv({
      ...validPublic,
      GEMINI_API_KEY: "gemini-key-placeholder",
      GEMINI_MODEL: undefined,
    });
    expect(env.GEMINI_MODEL).toBe("gemini-3.5-flash-lite");
  });

  it("names missing GEMINI_API_KEY clearly", async () => {
    const { parseServerEnv } = await import("./env");
    expect(() =>
      parseServerEnv({
        ...validPublic,
        GEMINI_API_KEY: undefined,
        GEMINI_MODEL: undefined,
      })
    ).toThrow(/GEMINI_API_KEY/);
  });
});
