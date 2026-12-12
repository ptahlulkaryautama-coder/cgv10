"use client";

import { useState } from "react";
import { SearchableClusterSelect } from "@/app/components/searchable-cluster-select";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

interface EditAddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCluster?: string;
  currentBlock?: string;
  onSaved: (newCluster: string, newBlock: string) => void;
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

  if (!isOpen) return null;

  const previewAddress = `${cluster.trim() || "(Pilih Cluster)"} ${blockOrUnit.trim() || "(Isi No. Unit)"}`.trim();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanCluster = cluster.trim();
    const cleanBlock = blockOrUnit.trim();

    if (!cleanCluster) {
      setErrorMsg("Harap pilih nama cluster.");
      return;
    }

    if (!cleanBlock) {
      setErrorMsg("Harap isi blok atau nomor unit rumah Anda (misal: 12, A-12).");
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

      if (!session?.access_token) {
        throw new Error("Sesi login Anda tidak aktif. Harap muat ulang halaman.");
      }

      // 1. Call server API route with service_role privileges
      const res = await fetch("/api/portal/update-address", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          cluster: cleanCluster,
          block_or_unit: cleanBlock,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui alamat.");
      }

      const finalCluster = data.cluster || cleanCluster;
      const finalBlock = data.block_or_unit || cleanBlock;

      // 2. Clear success notification without client-side auth metadata tampering
      // SECURITY (SEC-01): Address changes must NOT bypass admin approval via localStorage
      // or client updateUser calls. Changes remain in pending_review until verified.
      setSuccessMsg(
        data.message ||
          "Permintaan penyesuaian alamat berhasil diajukan dan sedang menunggu verifikasi pengurus RT."
      );

      // 3. Notify parent component that a request was submitted
      onSaved(finalCluster, finalBlock);

      // Auto close after brief confirmation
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
        className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-[#00473e] px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
              </div>
              <div>
                <h3 id="edit-address-title" className="text-base font-extrabold text-white leading-tight">
                  Sesuaikan Alamat Rumah
                </h3>
                <p className="text-xs text-emerald-200/80 mt-0.5">
                  Ajukan permohonan penyesuaian unit rumah ke pengurus RT
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Tutup modal"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Live Preview Box */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <span className="block text-[10px] font-black uppercase tracking-wider text-emerald-800">
              Preview Pengajuan Alamat Baru
            </span>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-base">🏠</span>
              <p className="text-sm font-extrabold text-slate-900 truncate">
                {previewAddress}
              </p>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 leading-tight">
              Permintaan alamat ini akan ditinjau oleh pengurus RT sebelum resmi aktif di Profil Rumah, Iuran, dan Kuitansi.
            </p>
          </div>

          {/* Verification Notice */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[11px] font-medium text-amber-900 flex items-start gap-2">
            <span className="text-amber-700 font-bold">ℹ️</span>
            <span>
              Demi keamanan dan keabsahan data iuran warga, perubahan alamat memerlukan verifikasi pengurus RT sebelum diaktifkan.
            </span>
          </div>

          {/* Cluster Selection */}
          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-bold text-slate-700">
              Cluster Perumahan <span className="text-rose-500">*</span>
            </label>
            <SearchableClusterSelect
              value={cluster}
              onChange={(val) => {
                setCluster(val);
                setErrorMsg(null);
              }}
              placeholder="Pilih atau ketik cluster (mis: Colosseum)"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none transition-colors focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {/* Block / Unit Number Input */}
          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-bold text-slate-700">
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
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none transition-colors focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="text-[11px] text-slate-400">
              Cukup tulis nomor rumah atau format blok yang Anda tempati saat ini.
            </p>
          </div>

          {/* Status Banners */}
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 flex items-start gap-2">
              <span className="text-rose-600 font-bold">⚠️</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <span>✅</span>
              <span>{successMsg}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 min-h-11 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 min-h-11 rounded-xl bg-[#00473e] text-xs font-black text-white hover:bg-[#00382e] shadow-md shadow-emerald-950/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70 cursor-pointer"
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
