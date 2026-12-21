"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { logout } from "@/lib/auth/actions";
export function LogoutButton() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <>
      <Button
        variant="outline"
        className="w-full"
        loading={pending}
        loadingText="Cerrando sesión…"
        onClick={() =>
          start(async () => {
            const result = await logout();
            if (!result.ok) setError(result.error.message);
          })
        }
      >
        Cerrar sesión
      </Button>
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
