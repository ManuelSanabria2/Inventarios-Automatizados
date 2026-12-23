"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "./session";
import {
  loginSchema,
  registerSchema,
  recoverSchema,
  resetSchema,
  onboardingSchema,
} from "./schemas";

export type Result =
  | { ok: true; data: string }
  | { ok: false; error: { code: string; message: string } };
function fail(code: string, message: string): Result {
  return { ok: false, error: { code, message } };
}
function invalid(message?: string) {
  return fail("INVALID_FORM", message ?? "Revisa los campos del formulario.");
}

function authError(code?: string) {
  switch (code) {
    case "invalid_credentials":
      return fail(
        "INVALID_CREDENTIALS",
        "El correo o la contraseña no son correctos."
      );
    case "email_not_confirmed":
      return fail(
        "EMAIL_NOT_CONFIRMED",
        "Confirma tu correo antes de iniciar sesión."
      );
    case "user_already_exists":
    case "email_exists":
      return fail(
        "EMAIL_EXISTS",
        "Este correo ya está registrado. Inicia sesión o recupera tu contraseña."
      );
    case "weak_password":
      return fail(
        "WEAK_PASSWORD",
        "La contraseña es demasiado débil. Prueba una frase más larga con letras, números y símbolos."
      );
    case "same_password":
      return fail(
        "SAME_PASSWORD",
        "Elige una contraseña diferente de la anterior."
      );
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return fail(
        "RATE_LIMIT",
        "Demasiados intentos. Espera unos minutos antes de intentarlo otra vez."
      );
    case "signup_disabled":
      return fail("SIGNUP_DISABLED", "El registro está cerrado.");
    default:
      return fail(
        "AUTH_ERROR",
        "No se pudo completar la solicitud. Inténtalo de nuevo."
      );
  }
}

function callback(recovery = false) {
  const site =
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : "http://127.0.0.1:3000");
  return new URL("/auth/callback" + (recovery ? "?recuperar=1" : ""), site)
    .href;
}

// Ir directo al alta si falta la empresa. Si el proxy redirige la respuesta de
// una acción, la URL queda en /dashboard y el formulario de alta no se envía.
async function home(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: orgId, error } = await supabase.rpc("current_org_id");
  return error || orgId ? "/dashboard" : "/onboarding";
}

export async function login(form: FormData): Promise<Result> {
  await requireUser("guest");
  const input = loginSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return authError(error.code);
  redirect(await home(supabase));
}

export async function register(form: FormData): Promise<Result> {
  await requireUser("guest");
  const input = registerSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...input.data,
    options: { emailRedirectTo: callback() },
  });
  if (error) return authError(error.code);
  if (!data.session)
    return {
      ok: true,
      data: "Revisa tu correo y abre el enlace en este navegador para confirmar tu cuenta. Si ya tienes una cuenta, inicia sesión.",
    };
  redirect("/onboarding");
}

export async function recover(form: FormData): Promise<Result> {
  await requireUser("guest");
  const input = recoverSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    input.data.email,
    { redirectTo: callback(true) }
  );
  if (error && error.code !== "user_not_found") return authError(error.code);
  return {
    ok: true,
    data: "Si el correo está registrado, recibirás un enlace. Ábrelo en este navegador para cambiar tu contraseña.",
  };
}

export async function resetPassword(form: FormData): Promise<Result> {
  await requireUser("session");
  const input = resetSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser(input.data);
  if (error) return authError(error.code);
  redirect(await home(supabase));
}

export async function onboard(form: FormData): Promise<Result> {
  const { profile } = await requireUser("session");
  if (profile) redirect("/dashboard");
  const input = onboardingSchema.safeParse(
    form instanceof FormData ? Object.fromEntries(form) : {}
  );
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("bootstrap_organization", {
    p_org_name: input.data.company,
    p_full_name: input.data.fullName,
  });
  if (error && error.message !== "ALREADY_ONBOARDED")
    return fail(
      "ONBOARDING_ERROR",
      "No se pudo crear la organización. Inténtalo de nuevo."
    );
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function logout(): Promise<Result> {
  await requireUser("session");
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error)
    return fail(
      "SIGN_OUT_ERROR",
      "No se pudo cerrar la sesión. Inténtalo de nuevo."
    );
  revalidatePath("/", "layout");
  redirect("/login");
}
