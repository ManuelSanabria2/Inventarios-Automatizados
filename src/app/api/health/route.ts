import { z } from "zod";
import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env.public";

export async function GET() {
  try {
    const env = getPublicEnv();

    const response = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`,
      {
        method: "GET",
        headers: {
          apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );

    if (
      !response.ok ||
      !z.object({ name: z.literal("GoTrue") }).safeParse(await response.json())
        .success
    ) {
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
        service: "supabase-auth",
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
