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

    // Sanitize and validate length
    if (rawCluster.length > 50 || rawBlock.length > 50) {
      return NextResponse.json(
        { error: "Format nama cluster atau nomor blok melebihi batas karakter yang diizinkan." },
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

    // 1. Read-only lookup for existing household to match for admin convenience
    // SECURITY (SEC-01): NEVER automatically assign head_user_id, NEVER insert into
    // household_members, and NEVER create a verified household on behalf of the resident.
    // Household association MUST be verified and approved by authorized RT administrators.
    let targetHouseholdId: string | null = null;
    const { data: existingHh } = await supabaseAdmin
      .from("households")
      .select("id, cluster, block_or_unit")
      .ilike("cluster", cluster)
      .ilike("block_or_unit", blockOrUnit)
      .limit(1)
      .maybeSingle();

    if (existingHh?.id) {
      targetHouseholdId = existingHh.id;
    }

    // 2. Submit or update request with status 'pending_review'
    // SECURITY (SEC-01): Self-service address updates MUST be placed in pending_review.
    // Status 'approved' is strictly reserved for the admin RPC approve_resident_registration_request.
    const { data: existingRegs } = await supabaseAdmin
      .from("resident_registration_requests")
      .select("id, status")
      .or(`requested_user_id.eq.${userId},email.ilike.${userEmail}`)
      .order("created_at", { ascending: false });

    const pendingRequest = existingRegs?.find((r) => r.status === "pending_review");

    if (pendingRequest) {
      // Update existing pending request
      const { error: updateErr } = await supabaseAdmin
        .from("resident_registration_requests")
        .update({
          cluster,
          block_or_unit: blockOrUnit,
          display_name: displayName,
          matched_household_id: targetHouseholdId,
          admin_note: "Pengajuan perubahan alamat diperbarui oleh warga (menunggu verifikasi pengurus RT)",
          updated_at: new Date().toISOString(),
        })
        .eq("id", pendingRequest.id);

      if (updateErr) {
        throw new Error(`Gagal memperbarui permohonan alamat: ${updateErr.message}`);
      }
    } else {
      // Create new request with status 'pending_review'
      const { error: insertErr } = await supabaseAdmin
        .from("resident_registration_requests")
        .insert({
          requested_user_id: userId,
          email: userEmail,
          display_name: displayName,
          phone: user.phone || null,
          cluster,
          block_or_unit: blockOrUnit,
          matched_household_id: targetHouseholdId,
          status: "pending_review",
          admin_note: "Pengajuan penyesuaian alamat mandiri via Portal (menunggu verifikasi pengurus RT)",
        });

      if (insertErr) {
        throw new Error(`Gagal mencatat permohonan alamat: ${insertErr.message}`);
      }
    }

    // 3. Update profiles table display_name if needed (safe non-address field)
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
      status: "pending_review",
      cluster,
      block_or_unit: blockOrUnit,
      full_address: `${cluster} ${blockOrUnit}`.trim(),
      message:
        "Permintaan penyesuaian alamat berhasil diajukan dan sedang menunggu verifikasi pengurus RT.",
    });
  } catch (error: unknown) {
    console.error("Error updating resident address request:", error);
    const msg =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan sistem saat mengajukan penyesuaian alamat.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
