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
  console.log("=== 1. Checking Auth Users ===");
  const { data: { users }, error: usersErr } = await supabaseAdmin.auth.admin.listUsers();
  if (usersErr) console.error("Error listing users:", usersErr);
  else {
    console.log(`Found ${users.length} auth users:`);
    for (const u of users) {
      console.log(`- ID: ${u.id} | Email: ${u.email} | Meta:`, JSON.stringify(u.user_metadata));
    }
  }

  console.log("\n=== 2. Checking profiles table ===");
  const { data: profiles, error: profErr } = await supabaseAdmin.from("profiles").select("*");
  if (profErr) console.error("Error fetching profiles:", profErr);
  else {
    console.log(`Found ${profiles.length} profiles:`);
    for (const p of profiles) {
      console.log(`- ID: ${p.id} | Display: ${p.display_name} | Phone: ${p.phone} | Status: ${p.status}`);
    }
  }

  console.log("\n=== 3. Checking resident_registration_requests table ===");
  const { data: regRequests, error: regErr } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("*");
  if (regErr) console.error("Error fetching reg requests:", regErr);
  else {
    console.log(`Found ${regRequests.length} registration requests:`);
    for (const r of regRequests) {
      console.log(
        `- ID: ${r.id} | Email: ${r.email} | Name: ${r.display_name} | Cluster: ${r.cluster} | Block: ${r.block_or_unit} | Status: ${r.status} | MatchedHH: ${r.matched_household_id} | UserID: ${r.requested_user_id}`
      );
    }
  }

  console.log("\n=== 4. Checking households table ===");
  const { data: households, error: hhErr } = await supabaseAdmin.from("households").select("*");
  if (hhErr) console.error("Error fetching households:", hhErr);
  else {
    console.log(`Found ${households.length} households:`);
    const ahlulHh = households.filter(h => 
      (h.primary_contact_name && h.primary_contact_name.toLowerCase().includes("ahlul")) ||
      (h.cluster && h.cluster.toLowerCase().includes("colos")) ||
      (h.block_or_unit && h.block_or_unit.includes("12"))
    );
    console.log(`Matching Ahlul/Colosseum in households:`, ahlulHh);
  }

  console.log("\n=== 5. Checking household_members table ===");
  const { data: members, error: memErr } = await supabaseAdmin.from("household_members").select("*");
  if (memErr) console.error("Error fetching household_members:", memErr);
  else {
    console.log(`Found ${members.length} household_members:`, members);
  }

  console.log("\n=== 6. Does resident_profiles exist? ===");
  const { data: rp, error: rpErr } = await supabaseAdmin.from("resident_profiles").select("*").limit(1);
  console.log("resident_profiles error:", rpErr?.message, "data:", rp);
}

main().catch(console.error);
