import type { Database } from "@/lib/types/database";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env.public";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const env = getPublicEnv();

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        },
      },
    }
  );

  const path = request.nextUrl.pathname;
  if (
    path === "/api/health" ||
    path === "/auth/callback" ||
    (process.env.NODE_ENV === "development" && path === "/dev/ui")
  )
    return supabaseResponse;

  function go(destination: string) {
    const response = NextResponse.redirect(
      new URL(destination, request.url),
      303
    );
    for (const cookie of supabaseResponse.cookies.getAll())
      response.cookies.set(cookie);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const guest = ["/login", "/registro", "/recuperar"].includes(path);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return guest ? supabaseResponse : go("/login");
  if (path === "/restablecer") return supabaseResponse;
  const { data: orgId, error } = await supabase.rpc("current_org_id");
  if (error)
    return new NextResponse(
      "No se pudo consultar tu organización. Inténtalo de nuevo.",
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  if (!orgId)
    return path === "/onboarding" ? supabaseResponse : go("/onboarding");
  if (guest || path === "/onboarding" || path === "/") return go("/dashboard");
  return supabaseResponse;
}
