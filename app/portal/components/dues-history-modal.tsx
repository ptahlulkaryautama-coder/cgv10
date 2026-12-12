"use client";

import { useEffect, useState } from "react";
import type { ReceiptData } from "./receipt-modal";

export type DuesHistoryRecapRow = {
  household_id: string;
  cluster: string;
  block_or_unit: string;
  payment_id: string;
  paid_at: string;
  amount: number;
  method: "transfer" | "cash" | "qris" | "other";
  reference_no: string | null;
  payer_name: string | null;
  verification_status: "pending" | "verified" | "rejected" | "void";
  due_period_month: number | null;
  due_period_year: number | null;
  period_count: number;
  period_label: string;
};

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenReceipt: (data: ReceiptData) => void;
  residentName?: string;
  cluster?: string;
  blockOrUnit?: string;
  residentId?: string;
  recapRows?: DuesHistoryRecapRow[];
}

function formatPaymentMethod(method: DuesHistoryRecapRow["method"]) {
  if (method === "transfer") return "Transfer Bank";
  if (method === "qris") return "QRIS";
  if (method === "cash") return "Tunai";
  return "Lainnya";
}

function getPaymentYear(row: DuesHistoryRecapRow) {
  if (row.due_period_year) return String(row.due_period_year);
  const parsed = new Date(row.paid_at);
  return Number.isNaN(parsed.getTime()) ? String(new Date().getFullYear()) : String(parsed.getFullYear());
}

function formatPaymentDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * SCREEN 4: RIWAYAT IURAN (Modal / Sub-Screen)
 * Sesuai mockup layar keempat:
 * Header: ← Riwayat Iuran
 * Dropdown Tahun: 2026 ⌄
 * Tabel Header: Bulan | Status | Tanggal Bayar | >
 * Baris per bulan dengan badge hijau ✔ Lunas, tanggal bayar, dan chevron panah kanan
 * yang saat diklik langsung membuka Kuitansi Pembayaran resmi (Screen 6).
 */
export function DuesHistoryModal({
  isOpen,
  onClose,
  onOpenReceipt,
  residentName = "Warga RT 010",
  cluster = "",
  blockOrUnit = "",
  residentId = "CGV-010-0000",
  recapRows = [],
}: HistoryModalProps) {
  const [selectedYear, setSelectedYear] = useState("all");

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const availableYears = Array.from(
    new Set([String(new Date().getFullYear()), ...recapRows.map(getPaymentYear)])
  ).sort((a, b) => Number(b) - Number(a));
  const filteredRows =
    selectedYear === "all"
      ? recapRows
      : recapRows.filter((row) => getPaymentYear(row) === selectedYear);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl transition-all">
        {/* Top Header App Bar */}
        <div className="flex items-center justify-between bg-[#00473e] px-4 py-3.5 text-white">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-sm font-semibold text-white hover:text-emerald-200 transition-colors"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span>Riwayat Iuran</span>
          </button>
          <div className="w-6" />
        </div>

        {/* Content Body (Matching Screen 4 Mockup) */}
        <div className="p-4 max-h-[82vh] overflow-y-auto">
          {/* Year Selector Dropdown Pill */}
          <div className="mb-3.5 flex items-center justify-between">
            <div className="relative inline-block">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="appearance-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 pr-8 text-xs font-bold text-slate-800 outline-none focus:border-emerald-600 shadow-sm"
              >
                <option value="all">Semua Tahun</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              {filteredRows.length} catatan
            </span>
          </div>

          {/* Table Header: Periode | Status | Tanggal Bayar */}
          <div className="grid grid-cols-12 border-b border-slate-200 pb-2 px-1 text-[11px] font-bold text-slate-700">
            <div className="col-span-4">Periode</div>
            <div className="col-span-4 text-center">Status</div>
            <div className="col-span-4 text-right">Tanggal Bayar</div>
          </div>

          {/* Rows List */}
          <div className="divide-y divide-slate-100">
            {filteredRows.length > 0 ? (
              filteredRows.map((row) => {
                const dateLabel = formatPaymentDate(row.paid_at);
                const periodLabel = row.period_label || `Periode ${row.period_count || 1} Bulan`;
                const isVerified = row.verification_status === "verified";
                const isPending = row.verification_status === "pending";
                const isRejected = row.verification_status === "rejected";

                return (
                  <div
                    key={row.payment_id}
                    onClick={() => {
                      if (!isVerified) return;
                      onClose();
                      onOpenReceipt({
                        name: residentName,
                        cluster,
                        blockOrUnit,
                        residentId,
                        monthPeriod: periodLabel,
                        paymentDate: dateLabel,
                        amount: Number(row.amount || 0),
                        paymentMethod: formatPaymentMethod(row.method),
                        referenceNo: row.reference_no || row.payment_id.slice(0, 10),
                      });
                    }}
                    role={isVerified ? "button" : undefined}
                    tabIndex={isVerified ? 0 : undefined}
                    className={`grid grid-cols-12 items-center py-3 px-1 text-xs transition-colors ${
                      isVerified ? "hover:bg-slate-50 active:bg-slate-100 cursor-pointer" : ""
                    }`}
                  >
                    <div className="col-span-4 font-semibold text-slate-900 truncate">
                      {periodLabel}
                    </div>
                    <div className="col-span-4 flex justify-center">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                          <svg className="h-3 w-3 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                          Lunas
                        </span>
                      ) : isPending ? (
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          Verifikasi
                        </span>
                      ) : isRejected ? (
                        <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Ditolak
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          Batal
                        </span>
                      )}
                    </div>
                    <div className="col-span-4 flex items-center justify-end gap-1 text-right text-[11px] text-slate-500 font-medium">
                      <span>{dateLabel}</span>
                      {isVerified && (
                        <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center">
                <p className="text-xs font-bold text-slate-800">Belum ada riwayat iuran</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Belum ada catatan pembayaran iuran yang terhubung ke unit ini
                  {selectedYear !== "all" ? ` pada tahun ${selectedYear}` : ""}.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
