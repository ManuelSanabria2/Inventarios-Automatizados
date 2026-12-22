import { requireUser } from "@/lib/auth/session";
import { readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { storedRule, type CatalogMaterial } from "@/lib/domain/rule-form";
import type { Tables } from "@/lib/types/database";
import { RulesList } from "./rules-list";

export default async function RulesPage() {
  const { orgId } = await requireUser();
  const db = await createClient();
  const [materials, rules] = await Promise.all([
    readPages<CatalogMaterial>((start, end) =>
      db
        .from("materials")
        .select("id,code,name,unit,category,is_active")
        .eq("org_id", orgId)
        .order("name")
        .order("id")
        .range(start, end)
    ),
    readPages<Tables<"material_rules">>((start, end) =>
      db
        .from("material_rules")
        .select("*")
        .eq("org_id", orgId)
        .order("is_active", { ascending: false })
        .order("name")
        .order("id")
        .range(start, end)
    ),
  ]);
  return (
    <RulesList materials={materials} rules={storedRule.array().parse(rules)} />
  );
}
