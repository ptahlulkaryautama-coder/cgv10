import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

const envPath = path.resolve(process.cwd(), ".env.local");
const envContent = fs.readFileSync(envPath, "utf-8");
const envVars = {};
for (const line of envContent.split("\n")) {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let value = match[2] || "";
    value = value.trim().replace(/^['"]|['"]$/g, "");
    envVars[match[1]] = value;
  }
}

const supabaseAdmin = createClient(
  envVars["NEXT_PUBLIC_SUPABASE_URL"],
  envVars["SUPABASE_SERVICE_ROLE_KEY"]
);

async function main() {
  const ptId = "c92eb1fd-85b4-466d-86e2-8e8196b3e98f";
  const zzId = "19a5dcf5-975a-4af4-b8ae-0bd855fbdd97";

  console.log("=== REG REQUEST FOR PT AHLUL ===");
  const { data: ptReg } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*")
    .or(`requested_user_id.eq.${ptId},email.ilike.%ahlulkaryautama%`);
  console.log("PT Ahlul Reg:", ptReg);

  console.log("\n=== HOUSEHOLD MEMBERS FOR PT & ZZ ===");
  const { data: hm } = await supabaseAdmin
    .from("household_members")
    .select("*, households(*)")
    .or(`user_id.eq.${ptId},user_id.eq.${zzId}`);
  console.log("Household members:", JSON.stringify(hm, null, 2));

  console.log("\n=== HOUSEHOLDS WHERE HEAD IS PT OR ZZ ===");
  const { data: hhHead } = await supabaseAdmin
    .from("households")
    .select("*")
    .or(`head_user_id.eq.${ptId},head_user_id.eq.${zzId}`);
  console.log("Households where head:", JSON.stringify(hhHead, null, 2));

  console.log("\n=== HOUSEHOLD WITH ID e6f0ab47-c41d-4d10-8df9-fbc5345dd628 ===");
  const { data: targetHh } = await supabaseAdmin
    .from("households")
    .select("*")
    .eq("id", "e6f0ab47-c41d-4d10-8df9-fbc5345dd628");
  console.log("Target household:", targetHh);

  console.log("\n=== ALL HOUSEHOLD MEMBERS FOR e6f0ab47 ===");
  const { data: targetHhMembers } = await supabaseAdmin
    .from("household_members")
    .select("*")
    .eq("household_id", "e6f0ab47-c41d-4d10-8df9-fbc5345dd628");
  console.log("Target household members:", targetHhMembers);
}

main().catch(console.error);
