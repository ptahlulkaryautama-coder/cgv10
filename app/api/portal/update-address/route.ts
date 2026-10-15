import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Official cluster aliases for normalization
const CLUSTER_ALIASES: Record<string, string> = {
  acacia: "Acacia",
  akasia: "Acacia",
  anthurium: "Anthurium",
  anturium: "Anthurium",
  antorium: "Anthurium",
  aurora: "Aurora",
  canyon: "Canyon",
  kenyon: "Canyon",
  caribbean: "Caribbean",
  caribean: "Caribbean",
  carebian: "Caribbean",
  carribean: "Caribbean",
  karibia: "Caribbean",
  chiswick: "Chiswick",
  "chis wick": "Chiswick",
  chiswik: "Chiswick",
  ciswik: "Chiswick",
  colosseum: "Colosseum",
  coloseum: "Colosseum",
  colloseum: "Colosseum",
  colosium: "Colosseum",
  koloseum: "Colosseum",
  gardenia: "Gardenia",
  greenwich: "Greenwich",
  "green wich": "Greenwich",
  grinwich: "Greenwich",
  mandeville: "Mandeville",
  mandevil: "Mandeville",
  mandevill: "Mandeville",
  mendevil: "Mandeville",
  mendeville: "Mandeville",
  meteora: "Meteora",
  pinnata: "Pinnata",
  pinata: "Pinnata",
  plumeria: "Plumeria",
  ruko: "Ruko",
  victoria: "Victoria",
  viktoria: "Victoria",
};

function normalizeCluster(rawCluster: string): string {
  const clean = (rawCluster || "").trim();
  const lower = clean.toLowerCase();
  return CLUSTER_ALIASES[lower] || clean;
}

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase service role environment variables not configured.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Token otentikasi tidak ditemukan. Harap login kembali." },
        { status: 401 }
      );
    }

    const token = authHeader.replace("Bearer ", "").trim();
    const supabaseAdmin = getSupabaseAdmin();

    // Verify token with Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !authData.user) {
      return NextResponse.json(
        { error: "Sesi otentikasi kedaluwarsa atau tidak valid." },
        { status: 401 }
      );
    }

    const user = authData.user;
    const userId = user.id;
    const userEmail = (user.email || "").toLowerCase().trim();

    const body = await req.json();
    const rawCluster = typeof body.cluster === "string" ? body.cluster.trim() : "";
    const rawBlock = typeof body.block_or_unit === "string" ? body.block_or_unit.trim() : "";

    if (!rawCluster) {
      return NextResponse.json(
        { error: "Nama cluster wajib dipilih." },
        { status: 400 }
      );
    }

    if (!rawBlock) {
      return NextResponse.json(
        { error: "Blok atau nomor unit rumah wajib diisi." },
        { status: 400 }
      );
    }

    const cluster = normalizeCluster(rawCluster);
    const blockOrUnit = rawBlock;
    const displayName =
      (user.user_metadata?.display_name as string) ||
      (user.user_metadata?.full_name as string) ||
      userEmail.split("@")[0] ||
      "Warga CGV10";

    // 1. Update Auth User Metadata
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...user.user_metadata,
        cluster,
        block_or_unit: blockOrUnit,
      },
    });

    // 2. Check if household exists or create one
    let targetHouseholdId: string | null = null;
    const { data: existingHh } = await supabaseAdmin
      .from("households")
      .select("id, cluster, block_or_unit, head_user_id")
      .ilike("cluster", cluster)
      .ilike("block_or_unit", blockOrUnit)
      .limit(1)
      .maybeSingle();

    if (existingHh?.id) {
      targetHouseholdId = existingHh.id;
      // If head_user_id is not assigned, assign to this user
      if (!existingHh.head_user_id) {
        await supabaseAdmin
          .from("households")
          .update({ head_user_id: userId, updated_at: new Date().toISOString() })
          .eq("id", targetHouseholdId);
      }
    } else {
      // Create new household record for this unit
      const { data: newHh, error: hhErr } = await supabaseAdmin
        .from("households")
        .insert({
          cluster,
          block_or_unit: blockOrUnit,
          unit_number: blockOrUnit,
          head_user_id: userId,
          primary_contact_name: displayName,
          primary_phone: user.phone || null,
          verification_status: "verified",
          occupancy_status: "active",
        })
        .select("id")
        .maybeSingle();

      if (!hhErr && newHh?.id) {
        targetHouseholdId = newHh.id;
      }
    }

    // 3. Link household_members if household exists
    if (targetHouseholdId) {
      const { data: existingMember } = await supabaseAdmin
        .from("household_members")
        .select("id")
        .eq("household_id", targetHouseholdId)
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();

      if (!existingMember?.id) {
        await supabaseAdmin.from("household_members").insert({
          household_id: targetHouseholdId,
          user_id: userId,
          full_name: displayName,
          relationship: "kepala_keluarga",
          verification_status: "verified",
          is_public: false,
        });
      }
    }

    // 4. Upsert/Update resident_registration_requests
    const { data: existingRegs } = await supabaseAdmin
      .from("resident_registration_requests")
      .select("id, status")
      .or(`requested_user_id.eq.${userId},email.ilike.${userEmail}`)
      .order("created_at", { ascending: false });

    if (existingRegs && existingRegs.length > 0) {
      // Update latest request
      const primaryReqId = existingRegs[0].id;
      await supabaseAdmin
        .from("resident_registration_requests")
        .update({
          cluster,
          block_or_unit: blockOrUnit,
          display_name: displayName,
          status: "approved",
          matched_household_id: targetHouseholdId,
          admin_note: "Alamat disesuaikan mandiri oleh warga via Portal",
          updated_at: new Date().toISOString(),
        })
        .eq("id", primaryReqId);
    } else {
      // Insert new approved registration request row
      await supabaseAdmin.from("resident_registration_requests").insert({
        requested_user_id: userId,
        email: userEmail,
        display_name: displayName,
        phone: user.phone || null,
        cluster,
        block_or_unit: blockOrUnit,
        matched_household_id: targetHouseholdId,
        status: "approved",
        admin_note: "Alamat didaftarkan mandiri oleh akun via Portal",
      });
    }

    // 5. Update profiles table display_name if needed
    try {
      await supabaseAdmin
        .from("profiles")
        .update({
          display_name: displayName,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);
    } catch {
      // non-blocking
    }

    return NextResponse.json({
      success: true,
      cluster,
      block_or_unit: blockOrUnit,
      full_address: `${cluster} ${blockOrUnit}`.trim(),
      message: "Alamat rumah berhasil diperbarui!",
    });
  } catch (error: unknown) {
    console.error("Error updating resident address:", error);
    const msg = error instanceof Error ? error.message : "Terjadi kesalahan sistem saat memperbarui alamat.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
