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
  const { data: regRequests } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*")
    .eq("email", "zz.fahrezy@gmail.com");
  console.log("=== REG REQUESTS FOR zz.fahrezy@gmail.com ===", JSON.stringify(regRequests, null, 2));

  const { data: userRoles } = await supabaseAdmin
    .from("user_roles")
    .select("*")
    .eq("user_id", "19a5dcf5-975a-4af4-b8ae-0bd855fbdd97");
  console.log("=== USER ROLES FOR 19a5dcf5 ===", JSON.stringify(userRoles, null, 2));

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("id", "19a5dcf5-975a-4af4-b8ae-0bd855fbdd97");
  console.log("=== PROFILES FOR 19a5dcf5 ===", JSON.stringify(profile, null, 2));

  // Also check admin invites
  const { data: invites } = await supabaseAdmin
    .from("admin_invites")
    .select("*");
  console.log("=== ADMIN INVITES ===", JSON.stringify(invites, null, 2));
}

main().catch(console.error);
