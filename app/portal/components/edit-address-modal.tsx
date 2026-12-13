"use client";

import { useEffect, useState } from "react";
import { SearchableClusterSelect } from "@/app/components/searchable-cluster-select";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { PortalIcon } from "./portal-icons";

interface EditAddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCluster?: string;
  currentBlock?: string;
  onSaved: (newCluster: string, newBlock: string) => void;
}

type ResidentContactInfo = {
  email: string;
  displayName: string;
  phone: string;
};

async function fetchResidentContact(
  supabase: ReturnType<typeof getSupabaseBrowserClient>,
): Promise<ResidentContactInfo | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, email, phone")
    .eq("id", user.id)
    .maybeSingle();

  let regDisplayName = "";
  let regPhone = "";
  const rawProfilePhone = (profile?.phone || "").trim();

  if (rawProfilePhone.length < 6) {
    const userEmail = (user.email || "").trim().toLowerCase();
    const filterExpr = userEmail
      ? `requested_user_id.eq.${user.id},email.ilike.${userEmail}`
      : `requested_user_id.eq.${user.id}`;
    const { data: latestReg } = await supabase
      .from("resident_registration_requests")
      .select("display_name, phone")
      .or(filterExpr)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    regDisplayName = (latestReg?.display_name || "").trim();
    regPhone = (latestReg?.phone || "").trim();
  }

  const resolvedEmail = (profile?.email || user.email || "").toLowerCase().trim();
  const metaName = (
    (user.user_metadata?.display_name as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    ""
  ).trim();
  const resolvedName = (
    profile?.display_name?.trim() ||
    regDisplayName ||
    metaName ||
    resolvedEmail.split("@")[0] ||
    "Warga CGV10"
  ).trim();
  const resolvedPhone = (
    rawProfilePhone ||
    regPhone ||
    user.phone ||
    (user.user_metadata?.phone as string | undefined) ||
    ""
  ).trim();

  return {
    email: resolvedEmail,
    displayName: resolvedName,
    phone: resolvedPhone,
  };
}

export function EditAddressModal({
  isOpen,
  onClose,
  currentCluster = "",
  currentBlock = "",
  onSaved,
}: EditAddressModalProps) {
  const [cluster, setCluster] = useState(currentCluster);
  const [blockOrUnit, setBlockOrUnit] = useState(currentBlock);
  const [contactInfo, setContactInfo] = useState<ResidentContactInfo>({
    email: "",
    displayName: "",
    phone: "",
  });
  const [phoneInput, setPhoneInput] = useState("");
  const [needsPhone, setNeedsPhone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [prevTrack, setPrevTrack] = useState({ isOpen, currentCluster, currentBlock });

  if (
    prevTrack.isOpen !== isOpen ||
    prevTrack.currentCluster !== currentCluster ||
    prevTrack.currentBlock !== currentBlock
  ) {
    setPrevTrack({ isOpen, currentCluster, currentBlock });
    if (isOpen) {
      setCluster(currentCluster);
      setBlockOrUnit(currentBlock);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;

    async function loadContact() {
      try {
        const supabase = getSupabaseBrowserClient();
        const info = await fetchResidentContact(supabase);
        if (!mounted || !info) return;
        setContactInfo(info);
        setPhoneInput(info.phone);
        setNeedsPhone(info.phone.length < 6);
      } catch {
        // Ignore lookup error; handleSubmit will verify session and contact again.
      }
    }

    void loadContact();

    return () => {
      mounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const previewAddress = `${cluster.trim() || "(Pilih Cluster)"} ${blockOrUnit.trim() || "(Isi No. Unit)"}`.trim();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanCluster = cluster.trim();
    const cleanBlock = blockOrUnit.trim();

    if (cleanCluster.length < 2 || cleanCluster.length > 50) {
      setErrorMsg("Harap pilih nama cluster yang valid (2–50 karakter).");
      return;
    }

    if (!cleanBlock || cleanBlock.length > 50) {
      setErrorMsg("Harap isi blok atau nomor unit rumah Anda (1–50 karakter).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        throw new Error("Sesi login Anda tidak aktif. Harap muat ulang halaman.");
      }

      let resolved = contactInfo;
      if (!resolved.email || !resolved.displayName) {
        const fetched = await fetchResidentContact(supabase);
        if (fetched) {
          resolved = fetched;
          setContactInfo(fetched);
        }
      }

      const cleanEmail = (resolved.email || session.user.email || "").toLowerCase().trim();
      const cleanName = (
        resolved.displayName ||
        cleanEmail.split("@")[0] ||
        "Warga CGV10"
      ).trim();
      const cleanPhone = (phoneInput.trim() || resolved.phone).trim();

      if (!cleanEmail) {
        throw new Error("Email akun tidak ditemukan. Harap login ulang.");
      }

      if (cleanPhone.length < 6 || cleanPhone.length > 40) {
        setNeedsPhone(true);
        setErrorMsg(
          "Nomor WhatsApp belum tersimpan di akun Anda. Harap isi nomor WhatsApp (minimal 6 digit) agar pengajuan alamat dapat diproses.",
        );
        return;
      }

      // SECURITY (SEC-01): Self-service address changes go strictly through the
      // pending_review registration request RPC and await RT admin verification.
      const { error: rpcError } = await supabase.rpc("submit_resident_registration_request", {
        p_email: cleanEmail,
        p_display_name: cleanName,
        p_phone: cleanPhone,
        p_cluster: cleanCluster,
        p_block_or_unit: cleanBlock,
      });

      if (rpcError) {
        throw new Error(rpcError.message || "Gagal mengajukan perubahan alamat.");
      }

      setSuccessMsg(
        "Permintaan penyesuaian alamat berhasil diajukan dan sedang menunggu verifikasi pengurus RT.",
      );

      onSaved(cleanCluster, cleanBlock);

      window.setTimeout(() => {
        onClose();
      }, 2000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat mengajukan perubahan alamat.";
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-address-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl border border-[#ded4c4] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 border border-white/15 text-[#f2e5bd]">
                <PortalIcon name="home" className="h-5 w-5" active />
              </div>
              <div>
                <h3 id="edit-address-title" className="text-base font-extrabold text-white leading-tight">
                  Sesuaikan Alamat Rumah
                </h3>
                <p className="text-xs text-white/75 mt-0.5">
                  Ajukan permohonan penyesuaian unit rumah ke pengurus RT
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Tutup modal"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white transition-colors"
            >
              <PortalIcon name="close" className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Live Preview Box */}
          <div className="rounded-2xl border border-[#003d34]/20 bg-[#e4f0ed]/65 p-3.5">
            <span className="block text-[10px] font-black uppercase tracking-wider text-[#003d34]">
              Preview Pengajuan Alamat Baru
            </span>
            <div className="mt-1 flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#003d34] text-[#f2e5bd]">
                <PortalIcon name="home" className="h-3.5 w-3.5" active />
              </span>
              <p className="text-sm font-extrabold text-[#1a1a1a] truncate">
                {previewAddress}
              </p>
            </div>
            <p className="mt-1 text-[11px] text-[#5f6f67] leading-tight">
              Permintaan alamat ini akan ditinjau oleh pengurus RT sebelum resmi aktif di Profil Rumah, Iuran, dan Kuitansi.
            </p>
          </div>

          {/* Verification Notice */}
          <div className="rounded-xl border border-[#d4af37]/45 bg-[#fcf7e8] p-3 text-[11px] font-medium text-[#5c4509] flex items-start gap-2">
            <PortalIcon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-[#8c680a]" />
            <span>
              Demi keamanan dan keabsahan data iuran warga, perubahan alamat memerlukan verifikasi pengurus RT sebelum diaktifkan.
            </span>
          </div>

          {/* Cluster Selection */}
          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-bold text-[#1a1a1a]">
              Cluster Perumahan <span className="text-rose-500">*</span>
            </label>
            <SearchableClusterSelect
              value={cluster}
              onChange={(val) => {
                setCluster(val);
                setErrorMsg(null);
              }}
              placeholder="Pilih atau ketik cluster (mis: Colosseum)"
              className="min-h-11 w-full rounded-xl border border-[#ded4c4] bg-[#f8f5f0] px-3.5 text-sm font-medium text-[#1a1a1a] outline-none transition-colors focus:border-[#003d34] focus:bg-white focus:ring-2 focus:ring-[#003d34]/15"
            />
          </div>

          {/* Block / Unit Number Input */}
          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-bold text-[#1a1a1a]">
              Blok / Nomor Unit Rumah <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={blockOrUnit}
              onChange={(e) => {
                setBlockOrUnit(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Contoh: 12 atau Blok A No. 12"
              className="min-h-11 w-full rounded-xl border border-[#ded4c4] bg-[#f8f5f0] px-3.5 text-sm font-medium text-[#1a1a1a] outline-none transition-colors focus:border-[#003d34] focus:bg-white focus:ring-2 focus:ring-[#003d34]/15"
            />
            <p className="text-[11px] text-[#5f6f67]">
              Cukup tulis nomor rumah atau format blok yang Anda tempati saat ini.
            </p>
          </div>

          {needsPhone && (
            <div className="space-y-1.5 text-left">
              <label className="block text-xs font-bold text-[#1a1a1a]">
                Nomor WhatsApp <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Contoh: 081234567890"
                className="min-h-11 w-full rounded-xl border border-[#ded4c4] bg-[#f8f5f0] px-3.5 text-sm font-medium text-[#1a1a1a] outline-none transition-colors focus:border-[#003d34] focus:bg-white focus:ring-2 focus:ring-[#003d34]/15"
              />
              <p className="text-[11px] text-[#5f6f67]">
                Diperlukan oleh pengurus RT untuk konfirmasi perubahan unit rumah Anda.
              </p>
            </div>
          )}

          {/* Status Banners */}
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 flex items-start gap-2">
              <PortalIcon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-[#003d34]/20 bg-[#e4f0ed] p-3 text-xs font-bold text-[#003d34] flex items-center gap-2">
              <PortalIcon name="checkCircle" className="h-4 w-4 shrink-0 text-[#003d34]" active />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 min-h-11 cursor-pointer rounded-xl border border-[#ded4c4] bg-white text-xs font-bold text-[#5f6f67] hover:bg-[#f8f5f0] transition-colors disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 min-h-11 cursor-pointer rounded-xl bg-[#003d34] text-xs font-black text-white hover:bg-[#002d27] shadow-md shadow-[#003d34]/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
            >
              {isSubmitting ? (
                <>
                  <svg className="h-4 w-4 animate-spin text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" />
                  </svg>
                  <span>Mengajukan...</span>
                </>
              ) : (
                <span>Ajukan Perubahan Alamat</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
