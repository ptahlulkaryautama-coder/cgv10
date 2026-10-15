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
  const { data: { users } } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of users) {
    if (
      u.email.includes("zz") ||
      u.email.includes("ahlul") ||
      u.id === "c92eb1fd-85b4-466d-86e2-8e8196b3e98f" ||
      u.id === "19a5dcf5-975a-4af4-b8ae-0bd855fbdd97"
    ) {
      console.log("MATCH:", u.id, u.email, JSON.stringify(u.user_metadata));
    }
  }
}

main().catch(console.error);
