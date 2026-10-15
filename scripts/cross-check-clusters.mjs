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
    .order("created_at", { ascending: false });

  console.log("Total requests:", regRequests.length);
  const byCluster = {};
  for (const r of regRequests) {
    byCluster[r.cluster] = (byCluster[r.cluster] || 0) + 1;
  }
  console.log("Requests by cluster:", byCluster);

  const approved = regRequests.filter(r => r.status === "approved");
  console.log(`Approved requests count: ${approved.length}`);
  
  // Check pengurus emails
  const pengurusEmails = [
    "nikodiponako7@gmail.com",
    "zulhendy@gmail.com",
    "dharma.doddy9@yahoo.co.uk",
    "mafluch@gmail.com",
    "adityafajar4114@gmail.com",
    "tjongwiechuan78@gmail.com",
    "zz.fahrezy@gmail.com"
  ];

  console.log("\n=== PENGURUS CROSS-CHECK ===");
  for (const pe of pengurusEmails) {
    const regs = regRequests.filter(r => r.email?.toLowerCase() === pe.toLowerCase());
    console.log(`Pengurus ${pe}:`, regs.map(r => ({
      name: r.display_name,
      cluster: r.cluster,
      block: r.block_or_unit,
      status: r.status,
      userId: r.requested_user_id
    })));
  }
}

main().catch(console.error);
