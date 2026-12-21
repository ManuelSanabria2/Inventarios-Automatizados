import { getInstallations } from "@/lib/team";
import { Directory } from "../directory";
export default async function InstallationsPage() {
  return <Directory kind="installation" items={await getInstallations()} />;
}
