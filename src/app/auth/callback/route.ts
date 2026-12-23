import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = z
    .string()
    .min(1)
    .max(2048)
    .regex(/^[a-zA-Z0-9._~-]+$/)
    .safeParse(params.get("code")).data;
  const recovery = z.literal("1").safeParse(params.get("recuperar")).success;
  const supabase = await createClient();
  const ok =
    code &&
    (await supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error }) => !error)
      .catch(() => false));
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
