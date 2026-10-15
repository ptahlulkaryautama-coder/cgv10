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
  const ids = [
    'c92eb1fd-85b4-466d-86e2-8e8196b3e98f',
    '90aceef6-931b-459d-a33f-630778c6dae1',
    '30ca8eea-2cd2-459d-b182-8e19ec9df9b3',
    '04b48c43-b35f-4e2f-a7bc-b5c8184a5b2d'
  ];
  for (const id of ids) {
    const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(id);
    console.log(id, user?.email);
  }
}

main().catch(console.error);
