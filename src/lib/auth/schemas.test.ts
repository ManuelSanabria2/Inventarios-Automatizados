import { it, expect } from "vitest";
import {
  loginSchema,
  registerSchema,
  recoverSchema,
  resetSchema,
  onboardingSchema,
} from "./schemas";
const email = "persona@example.com";
it("recorta el correo y conserva la contraseña al iniciar sesión", () => {
  expect(
    loginSchema.parse({ email: " " + email + " ", password: " x " })
  ).toEqual({ email, password: " x " });
  expect(loginSchema.safeParse({ email, password: "" }).success).toBe(false);
});
it.each(["correo", "usuario@", ""])(
  "rechaza el correo %s en acceso, alta y recuperación",
  (value) => {
    for (const schema of [loginSchema, registerSchema, recoverSchema])
      expect(
        schema.safeParse({ email: value, password: "contraseña" }).success
      ).toBe(false);
  }
);
it("valida las contraseñas nuevas y permite recuperar sin contraseña", () => {
  expect(recoverSchema.parse({ email })).toEqual({ email });
  for (const schema of [registerSchema, resetSchema]) {
    for (const password of ["1234567", "        "])
      expect(schema.safeParse({ email, password }).success).toBe(false);
    expect(schema.safeParse({ email, password: "abcD1234" }).success).toBe(
      true
    );
  }
});
it("exige los dos nombres y quita espacios exteriores", () => {
  expect(
    onboardingSchema.parse({ company: " Gas ", fullName: " Ana " })
  ).toEqual({ company: "Gas", fullName: "Ana" });
  for (const key of ["company", "fullName"])
    expect(
      onboardingSchema.safeParse({
        company: "Gas",
        fullName: "Ana",
        [key]: " ",
      }).success
    ).toBe(false);
});
