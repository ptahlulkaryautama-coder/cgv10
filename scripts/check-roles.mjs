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
  const { data: userRoles } = await supabaseAdmin.from("user_roles").select("*");
  console.log("Total user roles:", userRoles?.length);
  const byRole = {};
  for (const r of (userRoles || [])) {
    byRole[r.role] = (byRole[r.role] || 0) + 1;
    if (r.role !== "warga") {
      console.log("Non-warga role:", r);
    }
  }
  console.log("Role counts:", byRole);
}

main().catch(console.error);
