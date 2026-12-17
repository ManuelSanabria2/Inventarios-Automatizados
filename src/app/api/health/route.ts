import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env.public";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const env = getPublicEnv();
    await createClient();

    const response = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/`, {
      method: "GET",
      headers: {
        apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: "SUPABASE_UNREACHABLE",
          message: "No se pudo verificar la conectividad con Supabase.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        time: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "HEALTH_CHECK_FAILED",
        message: "No se pudo verificar la conectividad con Supabase.",
      },
      { status: 503 }
    );
  }
}
