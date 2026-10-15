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
  const { data: p } = await supabaseAdmin.from("profiles").select("*").limit(1);
  console.log("profiles columns:", Object.keys(p[0] || {}));

  const { data: h } = await supabaseAdmin.from("households").select("*").limit(1);
  console.log("households columns:", Object.keys(h[0] || {}));

  const { data: hm } = await supabaseAdmin.from("household_members").select("*").limit(1);
  console.log("household_members columns:", Object.keys(hm[0] || {}));

  const { data: r } = await supabaseAdmin.from("resident_registration_requests").select("*").limit(1);
  console.log("resident_registration_requests columns:", Object.keys(r[0] || {}));
}

main().catch(console.error);
