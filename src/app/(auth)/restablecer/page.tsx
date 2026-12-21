import { AuthForm } from "../auth-form";
import { requireUser } from "@/lib/auth/session";
export default async function Page() {
  await requireUser("session");
  return <AuthForm mode="restablecer" />;
}
