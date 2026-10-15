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

async function syncAhlulAccount(userId, userEmail, cluster, blockOrUnit) {
  console.log(`\n--- Syncing account ${userEmail} (${userId}) to ${cluster} ${blockOrUnit} ---`);

  // 1. Update Auth metadata
  const { data: userBefore } = await supabaseAdmin.auth.admin.getUserById(userId);
  await supabaseAdmin.auth.admin.updateUserById(userId, {
    user_metadata: {
      ...(userBefore?.user?.user_metadata || {}),
      cluster,
      block_or_unit: blockOrUnit,
    },
  });
  console.log("✓ Auth user metadata updated with cluster and block_or_unit.");

  // 2. Household check / link
  const targetHouseholdId = "e6f0ab47-c41d-4d10-8df9-fbc5345dd628";
  await supabaseAdmin
    .from("households")
    .update({
      head_user_id: userId,
      cluster: cluster,
      block_or_unit: blockOrUnit,
      unit_number: blockOrUnit,
      verification_status: "verified",
      occupancy_status: "active",
      updated_at: new Date().toISOString(),
    })
    .eq("id", targetHouseholdId);
  console.log("✓ Household e6f0ab47 updated with head_user_id and cluster/block.");

  // 3. Household members link
  const { data: existingMembers } = await supabaseAdmin
    .from("household_members")
    .select("id")
    .eq("household_id", targetHouseholdId)
    .eq("user_id", userId);

  if (!existingMembers || existingMembers.length === 0) {
    await supabaseAdmin.from("household_members").insert({
      household_id: targetHouseholdId,
      user_id: userId,
      full_name: userBefore?.user?.user_metadata?.display_name || "AHLUL FIRDAUS",
      relationship: "kepala_keluarga",
      verification_status: "verified",
      is_public: false,
    });
    console.log("✓ Household member record inserted linking user to household.");
  } else {
    console.log("✓ Household member link already exists.");
  }

  // 4. Resident Registration Requests
  const { data: existingRegs } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("id, status")
    .or(`requested_user_id.eq.${userId},email.ilike.${userEmail}`)
    .order("created_at", { ascending: false });

  if (existingRegs && existingRegs.length > 0) {
    await supabaseAdmin
      .from("resident_registration_requests")
      .update({
        cluster,
        block_or_unit: blockOrUnit,
        status: "approved",
        matched_household_id: targetHouseholdId,
        admin_note: "Alamat disesuaikan ke Colosseum 12",
        updated_at: new Date().toISOString(),
      })
      .eq("id", existingRegs[0].id);
    console.log(`✓ Registration request ${existingRegs[0].id} updated to approved.`);
  } else {
    await supabaseAdmin.from("resident_registration_requests").insert({
      requested_user_id: userId,
      email: userEmail,
      display_name: userBefore?.user?.user_metadata?.display_name || "AHLUL FIRDAUS",
      cluster,
      block_or_unit: blockOrUnit,
      matched_household_id: targetHouseholdId,
      status: "approved",
      admin_note: "Alamat didaftarkan via Portal",
    });
    console.log("✓ New approved registration request created.");
  }
}

async function main() {
  // Sync both PT Ahlul and ZZ Fahrezy to Colosseum 12
  await syncAhlulAccount("c92eb1fd-85b4-466d-86e2-8e8196b3e98f", "pt.ahlulkaryautama@gmail.com", "Colosseum", "12");
  await syncAhlulAccount("19a5dcf5-975a-4af4-b8ae-0bd855fbdd97", "zz.fahrezy@gmail.com", "Colosseum", "12");
  console.log("\n✅ All Ahlul accounts successfully synchronized to Colosseum 12!");
}

main().catch(console.error);
