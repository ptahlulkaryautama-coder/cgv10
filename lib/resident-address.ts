import type { SupabaseClient } from "@supabase/supabase-js";

export type ResolvedResidentAddress = {
  cluster: string;
  blockOrUnit: string;
  fullAddress: string;
  hasVerifiedAddress: boolean;
  householdId: string | null;
  registrationStatus?: "pending_review" | "approved" | "rejected";
  adminNote?: string;
  displayName?: string;
  source:
    | "rpc"
    | "approved_registration"
    | "household"
    | "registration_request"
    | "none";
};

type RpcAddressRow = {
  cluster: string | null;
  block_or_unit: string | null;
  household_id: string | null;
  registration_status: string | null;
  admin_note: string | null;
  display_name: string | null;
  source: string | null;
};

const LEGACY_STORAGE_KEYS = ["cgv_portal_cluster", "cgv_portal_block"] as const;

export function clearLegacyLocalAddressCache() {
  if (typeof window === "undefined") return;
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function formatResidentAddress(
  cluster?: string | null,
  blockOrUnit?: string | null,
  fallbackLabel = "Belum terverifikasi",
): string {
  const cleanCluster = (cluster ?? "").trim();
  const cleanBlock = (blockOrUnit ?? "").trim();
  const joined = `${cleanCluster} ${cleanBlock}`.trim();
  return joined || fallbackLabel;
}

function normalizeRegStatus(
  status?: string | null,
): "pending_review" | "approved" | "rejected" | undefined {
  if (status === "approved" || status === "pending_review" || status === "rejected") {
    return status;
  }
  return undefined;
}

export async function resolveResidentAddress(
  client: SupabaseClient,
  userId: string,
  email?: string | null,
): Promise<ResolvedResidentAddress> {
  clearLegacyLocalAddressCache();

  const cleanEmail = (email ?? "").trim().toLowerCase();

  // 1. Primary path: SECURITY DEFINER RPC (resolves households + multi-member + registration accurately)
  try {
    const { data: rpcRows, error: rpcError } = await client.rpc("get_my_resident_address");
    if (!rpcError && Array.isArray(rpcRows) && rpcRows.length > 0) {
      const row = rpcRows[0] as RpcAddressRow;
      const cluster = (row.cluster ?? "").trim();
      const blockOrUnit = (row.block_or_unit ?? "").trim();
      const registrationStatus = normalizeRegStatus(row.registration_status);
      const hasVerifiedAddress =
        Boolean(cluster || blockOrUnit) &&
        (registrationStatus === "approved" || row.source === "household");

      return {
        cluster,
        blockOrUnit,
        fullAddress: formatResidentAddress(cluster, blockOrUnit),
        hasVerifiedAddress,
        householdId: row.household_id ?? null,
        registrationStatus,
        adminNote: row.admin_note?.trim() || undefined,
        displayName: row.display_name?.trim() || undefined,
        source: "rpc",
      };
    }
  } catch {
    // Fallback below if migration hasn't been executed yet
  }

  // 2. Fallback path (pre-migration compatibility): query DB tables directly, NEVER localStorage or user_metadata
  const filterExpr = cleanEmail
    ? `requested_user_id.eq.${userId},email.ilike.${cleanEmail}`
    : `requested_user_id.eq.${userId}`;

  const { data: regRequests } = await client
    .from("resident_registration_requests")
    .select(
      "display_name, cluster, block_or_unit, matched_household_id, status, admin_note, reviewed_at, updated_at, created_at",
    )
    .or(filterExpr)
    .order("reviewed_at", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .order("created_at", { ascending: false });

  const approvedReg = (regRequests ?? []).find((r) => r.status === "approved");
  const pendingOrRejectedReg = (regRequests ?? []).find(
    (r) => r.status === "pending_review" || r.status === "rejected",
  );
  const latestReg = approvedReg || pendingOrRejectedReg || regRequests?.[0];

  if (approvedReg && (approvedReg.cluster || approvedReg.block_or_unit)) {
    const cluster = (approvedReg.cluster ?? "").trim();
    const blockOrUnit = (approvedReg.block_or_unit ?? "").trim();
    return {
      cluster,
      blockOrUnit,
      fullAddress: formatResidentAddress(cluster, blockOrUnit),
      hasVerifiedAddress: true,
      householdId: approvedReg.matched_household_id ?? null,
      registrationStatus: "approved",
      adminNote: approvedReg.admin_note?.trim() || undefined,
      displayName: approvedReg.display_name?.trim() || undefined,
      source: "approved_registration",
    };
  }

  // Check households via head_user_id or household_members
  try {
    const { data: headHh } = await client
      .from("households")
      .select("id, cluster, block_or_unit, primary_contact_name")
      .eq("head_user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (headHh?.cluster || headHh?.block_or_unit) {
      const cluster = (headHh.cluster ?? "").trim();
      const blockOrUnit = (headHh.block_or_unit ?? "").trim();
      return {
        cluster,
        blockOrUnit,
        fullAddress: formatResidentAddress(cluster, blockOrUnit),
        hasVerifiedAddress: true,
        householdId: headHh.id ?? null,
        registrationStatus: "approved",
        displayName: headHh.primary_contact_name?.trim() || undefined,
        source: "household",
      };
    }

    const { data: memberRow } = await client
      .from("household_members")
      .select("household_id, households(id, cluster, block_or_unit)")
      .eq("user_id", userId)
      .limit(1)
      .maybeSingle();

    const hh = memberRow?.households as
      | { id?: string; cluster?: string; block_or_unit?: string }
      | null
      | undefined;
    if (hh?.cluster || hh?.block_or_unit) {
      const cluster = (hh.cluster ?? "").trim();
      const blockOrUnit = (hh.block_or_unit ?? "").trim();
      return {
        cluster,
        blockOrUnit,
        fullAddress: formatResidentAddress(cluster, blockOrUnit),
        hasVerifiedAddress: true,
        householdId: hh.id ?? memberRow?.household_id ?? null,
        registrationStatus: "approved",
        source: "household",
      };
    }
  } catch {
    // ignore
  }

  if (latestReg && (latestReg.cluster || latestReg.block_or_unit)) {
    const cluster = (latestReg.cluster ?? "").trim();
    const blockOrUnit = (latestReg.block_or_unit ?? "").trim();
    const registrationStatus = normalizeRegStatus(latestReg.status);
    return {
      cluster,
      blockOrUnit,
      fullAddress: formatResidentAddress(cluster, blockOrUnit),
      hasVerifiedAddress: registrationStatus === "approved",
      householdId: latestReg.matched_household_id ?? null,
      registrationStatus,
      adminNote: latestReg.admin_note?.trim() || undefined,
      displayName: latestReg.display_name?.trim() || undefined,
      source: "registration_request",
    };
  }

  return {
    cluster: "",
    blockOrUnit: "",
    fullAddress: "Belum terverifikasi",
    hasVerifiedAddress: false,
    householdId: null,
    source: "none",
  };
}
