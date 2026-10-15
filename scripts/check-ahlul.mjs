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
  console.log("=== USERS SEARCH ===");
  const ahlulUsers = users.filter(u => 
    (u.email && u.email.toLowerCase().includes("ahlul")) ||
    (u.email && u.email.toLowerCase().includes("firdaus")) ||
    (JSON.stringify(u.user_metadata).toLowerCase().includes("ahlul"))
  );
  console.log("Ahlul Auth Users:", JSON.stringify(ahlulUsers, null, 2));

  console.log("\n=== REGISTRATION REQUESTS FOR AHLUL ===");
  const { data: regRequests } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*");
  const ahlulReg = regRequests.filter(r =>
    (r.email && r.email.toLowerCase().includes("ahlul")) ||
    (r.display_name && r.display_name.toLowerCase().includes("ahlul")) ||
    (r.display_name && r.display_name.toLowerCase().includes("firdaus")) ||
    (r.cluster && r.cluster.toLowerCase().includes("colo")) ||
    (r.block_or_unit && r.block_or_unit.includes("12"))
  );
  console.log("Ahlul / Colosseum Reg Requests:", JSON.stringify(ahlulReg, null, 2));

  console.log("\n=== ALL REGISTERED USERS AND THEIR REG REQUEST STATUS ===");
  for (const u of users) {
    const reg = regRequests.filter(r => r.requested_user_id === u.id || (r.email && r.email.toLowerCase() === u.email.toLowerCase()));
    console.log(`User ${u.email} (${u.id}):`, reg.map(r => ({ name: r.display_name, cluster: r.cluster, block: r.block_or_unit, status: r.status })));
  }
}

main().catch(console.error);
