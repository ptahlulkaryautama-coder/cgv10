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
  console.log("Total auth users:", users.length);
  for (const u of users) {
    const metaStr = JSON.stringify(u.user_metadata || {});
    if (
      u.email.toLowerCase().includes("ahlul") ||
      u.email.toLowerCase().includes("firdaus") ||
      metaStr.toLowerCase().includes("ahlul") ||
      metaStr.toLowerCase().includes("firdaus") ||
      u.email.toLowerCase().includes("admin") ||
      u.email.toLowerCase().includes("karya") ||
      u.email.toLowerCase().includes("pt")
    ) {
      console.log("MATCH USER:", u.id, u.email, metaStr);
    }
  }

  const { data: regRequests } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*");
  console.log("Total reg requests:", regRequests?.length);
  for (const r of (regRequests || [])) {
    if (
      r.email?.toLowerCase().includes("ahlul") ||
      r.display_name?.toLowerCase().includes("ahlul") ||
      r.display_name?.toLowerCase().includes("firdaus") ||
      r.cluster?.toLowerCase().includes("colo")
    ) {
      console.log("MATCH REG:", r.id, r.email, r.display_name, r.cluster, r.block_or_unit, r.status, r.requested_user_id);
    }
  }
}

main().catch(console.error);
