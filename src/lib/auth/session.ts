import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const readSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error("No se pudo consultar el perfil.");
  return { user, profile, orgId: profile?.org_id ?? null };
});

type Session = NonNullable<Awaited<ReturnType<typeof readSession>>>;
type Member = Session & {
  profile: NonNullable<Session["profile"]>;
  orgId: string;
};

export function requireUser(): Promise<Member>;
export function requireUser(mode: "session"): Promise<Session>;
export function requireUser(mode: "guest"): Promise<null>;
export async function requireUser(
  mode: "session" | "guest" | "member" = "member"
) {
  const session = await readSession();
  if (mode === "guest") {
    if (session) redirect(session.profile ? "/dashboard" : "/onboarding");
    return null;
  }
  if (!session) redirect("/login");
  if (mode === "member" && !session.profile) redirect("/onboarding");
  return session;
}
