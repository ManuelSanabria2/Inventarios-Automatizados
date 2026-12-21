import { AuthForm } from "../auth-form";
import { requireUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
export default async function Page() {
  if ((await requireUser("session")).profile) redirect("/dashboard");
  return <AuthForm mode="onboarding" />;
}
