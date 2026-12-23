import { contentPolicy } from "@/lib/security-headers";
import { getPublicEnv } from "@/lib/env.public";
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentPolicy(
    getPublicEnv().NEXT_PUBLIC_SUPABASE_URL,
    nonce,
    process.env.NODE_ENV === "development"
  );
  request.headers.set("Content-Security-Policy", policy);
  const response = await updateSession(request);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    // El navegador pide los archivos de instalación sin sesión.
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|manifest\\.json$|offline\\.html$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
