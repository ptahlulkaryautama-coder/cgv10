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
  const { data: { users } } = await supabaseAdmin.auth.admin.listUsers();
  const ahlul = users.find(u => 
    u.email?.toLowerCase().includes("ahlul") || 
    u.id === "c92eb1fd-85b4-466d-86e2-8e8196b3e98f"
  );
  console.log("=== AHLUL AUTH USER ===");
  console.log("ID:", ahlul?.id);
  console.log("Email:", ahlul?.email);
  console.log("Metadata:", ahlul?.user_metadata);

  console.log("\n=== REGISTRATION REQUEST BY USER ID OR EMAIL ===");
  if (ahlul) {
    const { data: regs } = await supabaseAdmin
      .from("resident_registration_requests")
      .select("*")
      .or(`requested_user_id.eq.${ahlul.id},email.ilike.${ahlul.email}`);
    console.log("Direct matching reg requests:", regs);
  }

  console.log("\n=== ALL REGISTRATION REQUESTS FOR COLOSSEUM ===");
  const { data: coloRegs } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*")
    .ilike("cluster", "%colo%");
  console.log("Colosseum reg requests:", coloRegs);

  console.log("\n=== ALL REGISTRATION REQUESTS FOR UNIT 12 ===");
  const { data: unit12Regs } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*")
    .ilike("block_or_unit", "%12%");
  console.log("Unit 12 reg requests:", unit12Regs);

  console.log("\n=== PROFILE FOR AHLUL ===");
  if (ahlul) {
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("*")
      .eq("id", ahlul.id);
    console.log("Profiles row:", prof);
  }

  console.log("\n=== HOUSEHOLDS FOR COLOSSEUM ===");
  const { data: hh } = await supabaseAdmin
    .from("households")
    .select("*")
    .ilike("cluster", "%colo%");
  console.log("Households:", hh);

  console.log("\n=== ALL USERS WITHOUT REGISTRATION REQUEST ===");
  const { data: allRegs } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("requested_user_id, email, cluster, block_or_unit, display_name");
  
  const userRegMap = new Map();
  for (const r of allRegs || []) {
    if (r.requested_user_id) userRegMap.set(r.requested_user_id, r);
    if (r.email) userRegMap.set(r.email.toLowerCase(), r);
  }

  for (const u of users) {
    const hasReg = userRegMap.has(u.id) || (u.email && userRegMap.has(u.email.toLowerCase()));
    if (!hasReg) {
      console.log(`User WITHOUT reg request: ${u.id} | ${u.email} | meta: ${JSON.stringify(u.user_metadata)}`);
    }
  }
}

main().catch(console.error);
