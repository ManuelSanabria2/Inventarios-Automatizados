import { getTechnicians } from "@/lib/team";
import { Directory } from "../directory";
export default async function TechniciansPage() {
  return <Directory kind="technician" items={await getTechnicians()} />;
}
