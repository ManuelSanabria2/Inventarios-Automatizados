"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Input, Button } from "@/components/ui";
import {
  login,
  register,
  recover,
  resetPassword,
  onboard,
  type Result,
} from "@/lib/auth/actions";
import { LogoutButton } from "@/components/domain/logout-button";

const forms = {
  login: [
    "Inicia sesión",
    "Accede al inventario de tu empresa.",
    "Iniciar sesión",
    login,
  ],
  registro: [
    "Crea tu cuenta",
    "Usa tu correo para acceder al inventario.",
    "Crear cuenta",
    register,
  ],
  recuperar: [
    "Recupera tu contraseña",
    "Te enviaremos un enlace para elegir una contraseña nueva.",
    "Enviar enlace",
    recover,
  ],
  restablecer: [
    "Cambia tu contraseña",
    "Elige una contraseña nueva para tu cuenta.",
    "Guardar contraseña",
    resetPassword,
  ],
  onboarding: [
    "Configura tu empresa",
    "Estos nombres aparecerán en tu cuenta y en el panel de inicio.",
    "Crear organización",
    onboard,
  ],
} as const;
const link =
  "inline-flex min-h-11 items-center font-medium text-primary hover:underline";
export function AuthForm({ mode }: { mode: keyof typeof forms }) {
  const [title, description, label, submit] = forms[mode];
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>();
  const [visible, setVisible] = useState(false);
  const invalid = useSearchParams().get("enlace") === "invalido";
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 mb-6 text-sm text-foreground-muted">{description}</p>
      {invalid && !result && (
        <p className="mb-4 text-sm text-error" role="alert">
          El enlace no es válido o ya venció. Solicita otro y ábrelo en el mismo
          navegador.
        </p>
      )}
      <form
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setResult(undefined);
          start(async () => {
            try {
              setResult(await submit(data));
            } catch {
              setResult({
                ok: false,
                error: {
                  code: "NETWORK",
                  message:
                    "No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.",
                },
              });
            }
          });
        }}
      >
        {mode === "onboarding" ? (
          <>
            <Input
              name="company"
              label="Nombre de la empresa"
              autoComplete="organization"
              maxLength={120}
              required
            />
            <Input
              name="fullName"
              label="Nombre completo"
              autoComplete="name"
              maxLength={120}
              required
            />
          </>
        ) : (
          <>
            {mode !== "restablecer" && (
              <Input
                name="email"
                type="email"
                autoComplete="email"
                label="Correo electrónico"
                placeholder="nombre@empresa.com"
                required
              />
            )}
            {mode !== "recuperar" && (
              <div>
                <div className="relative">
                  <Input
                    name="password"
                    label={
                      mode === "restablecer" ? "Nueva contraseña" : "Contraseña"
                    }
                    type={visible ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    className="pr-24"
                    required
                  />
                  <button
                    className="absolute right-0 bottom-0 min-h-11 px-3 text-sm font-semibold text-primary"
                    aria-label={
                      (visible ? "Ocultar" : "Mostrar") + " contraseña"
                    }
                    type="button"
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
                {mode === "login" ? (
                  <Link className={link + " text-sm"} href="/recuperar">
                    ¿Olvidaste tu contraseña?
                  </Link>
                ) : (
                  <p className="mt-2 text-sm text-foreground-muted">
                    Usa al menos 8 caracteres.
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {result && (
          <p
            role={result.ok ? "status" : "alert"}
            className={
              result.ok ? "text-success text-sm" : "text-error text-sm"
            }
          >
            {result.ok ? result.data : result.error.message}
          </p>
        )}
        <Button
          className="w-full"
          type="submit"
          loading={pending}
          loadingText="Un momento…"
        >
          {label}
        </Button>
      </form>
      <div className="mt-5 border-t border-border-subtle pt-3 text-center text-sm text-foreground-muted">
        {mode === "login" ? (
          <>
            ¿No tienes cuenta?{" "}
            <Link href="/registro" className={link}>
              Regístrate
            </Link>
          </>
        ) : mode === "onboarding" || mode === "restablecer" ? (
          <LogoutButton />
        ) : (
          <Link href="/login" className={link}>
            Volver a iniciar sesión
          </Link>
        )}
      </div>
    </>
  );
}
