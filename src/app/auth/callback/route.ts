import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const recovery = params.get("recuperar") === "1";
  const supabase = await createClient();
  const ok = code && !(await supabase.auth.exchangeCodeForSession(code)).error;
  const target = ok
    ? recovery
      ? "/restablecer"
      : "/dashboard"
    : recovery
      ? "/recuperar?enlace=invalido"
      : "/login?enlace=invalido";
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: target },
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
