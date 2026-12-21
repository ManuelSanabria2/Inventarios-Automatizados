import { z } from "zod";

const email = z
  .string()
  .trim()
  .pipe(z.email("Escribe un correo electrónico válido."));
const newPassword = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .refine(
    (s) => s.trim().length > 0,
    "La contraseña no puede contener solo espacios."
  );
const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, "Escribe " + label + ".")
    .max(120, "Usa un máximo de 120 caracteres.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Escribe tu contraseña."),
});
export const registerSchema = z.object({ email, password: newPassword });
export const recoverSchema = z.object({ email });
export const resetSchema = z.object({ password: newPassword });
export const onboardingSchema = z.object({
  company: name("el nombre de la empresa"),
  fullName: name("tu nombre completo"),
});
