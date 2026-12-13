"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { PortalSplashScreen } from "./portal-splash-screen";
import { ResidentIdCardMini } from "./components/resident-id-card-modal";
import { type DuesHistoryRecapRow } from "./components/dues-history-modal";
import { type ReceiptData } from "./components/receipt-modal";
import { formatResidentAddress, resolveResidentAddress } from "@/lib/resident-address";
import { EditAddressModal } from "./components/edit-address-modal";
import { PortalIcon, type PortalIconName } from "./components/portal-icons";

type DbNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
};

type PortalNotification = {
  id: string;
  title: string;
  message: string;
  time: string;
  type: string;
  unread: boolean;
  link?: string;
};

function notifTypeIconName(type: string): PortalIconName {
  switch (type) {
    case "registration_approved":
      return "checkCircle";
    case "registration_rejected":
      return "close";
    case "service_request_updated":
      return "fileText";
    case "palugada_approved":
      return "store";
    case "palugada_rejected":
      return "info";
    default:
      return "bell";
  }
}

function notifEntityLink(type: string, entityId: string | null): string | undefined {
  if (!entityId) return undefined;
  switch (type) {
    case "registration_approved":
    case "registration_rejected":
      return "/portal/profil-rumah/";
    case "service_request_updated":
      return "/layanan/";
    case "palugada_approved":
    case "palugada_rejected":
      return "/palugada/";
    default:
      return undefined;
  }
}

function formatNotifTime(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Baru saja";
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam yang lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(new Date(isoString));
}

function dbNotifToPortal(n: DbNotification): PortalNotification {
  return {
    id: n.id,
    title: n.title,
    message: n.body,
    time: formatNotifTime(n.created_at),
    type: n.type,
    unread: !n.is_read,
    link: notifEntityLink(n.type, n.entity_id),
  };
}

type PortalUser = {
  id: string;
  displayName: string;
  email?: string;
  avatarUrl?: string;
  isAdmin: boolean;
  blockAddress?: string;
  registrationCluster?: string;
  registrationBlock?: string;
};

type RoleRow = { role: string };

const adminRoles = new Set([
  "super_admin",
  "ketua_rt",
  "sekretaris",
  "bendahara",
  "palugada_reviewer",
  "admin_support_1",
  "admin_support_2",
  "admin_support_3",
  "admin_support_4",
  "admin_support_5",
]);

const knownPengurusEmails = new Set([
  "dharma.doddy9@yahoo.co.uk",
  "zulhendy@gmail.com",
  "nikodiponako7@gmail.com",
]);

export type DuesStatusInfo = {
  status: "lunas" | "pending" | "unpaid" | "no_data";
  statusText: string;
  coverageText?: string;
  monthlyAmount: number;
  lastPaymentDate?: string;
  pendingCount: number;
  pendingAmount: number;
  recapRows: DuesHistoryRecapRow[];
};

function formatPaymentMethod(method: DuesHistoryRecapRow["method"]) {
  if (method === "transfer") return "Transfer Bank";
  if (method === "qris") return "QRIS";
  if (method === "cash") return "Tunai";
  return "Lainnya";
}

function getCurrentMonthLabel() {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date());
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

function formatRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function computeDuesStatus(rows: DuesHistoryRecapRow[]): DuesStatusInfo {
  const verifiedRows = rows.filter((r) => r.verification_status === "verified");
  const pendingRows = rows.filter((r) => r.verification_status === "pending");
  const pendingAmount = pendingRows.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const latestVerifiedPayment = [...verifiedRows].sort(
    (a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime()
  )[0];

  const lastPaymentDate = latestVerifiedPayment
    ? new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(
        new Date(latestVerifiedPayment.paid_at)
      )
    : undefined;

  const coverageDates = verifiedRows
    .map((row) => {
      if (!row.due_period_month || !row.due_period_year) return null;
      return new Date(row.due_period_year, row.due_period_month - 1 + row.period_count, 0);
    })
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.getTime() - a.getTime());

  const latestCoverageDate = coverageDates[0] || null;
  const coverageText = latestCoverageDate
    ? new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(latestCoverageDate)
    : undefined;

  const now = new Date();
  const currentEndOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  if (pendingRows.length > 0 && (!latestCoverageDate || latestCoverageDate < currentEndOfMonth)) {
    return {
      status: "pending",
      statusText: `${pendingRows.length} Menunggu Verifikasi`,
      coverageText,
      monthlyAmount: 10_000,
      lastPaymentDate,
      pendingCount: pendingRows.length,
      pendingAmount,
      recapRows: rows,
    };
  }

  if (latestCoverageDate && latestCoverageDate >= currentEndOfMonth) {
    return {
      status: "lunas",
      statusText: `LUNAS S/D ${(coverageText || "").toUpperCase()}`,
      coverageText,
      monthlyAmount: 10_000,
      lastPaymentDate,
      pendingCount: pendingRows.length,
      pendingAmount,
      recapRows: rows,
    };
  }

  if (rows.length === 0) {
    return {
      status: "no_data",
      statusText: "BELUM ADA DATA IURAN",
      coverageText: undefined,
      monthlyAmount: 10_000,
      lastPaymentDate: undefined,
      pendingCount: 0,
      pendingAmount: 0,
      recapRows: [],
    };
  }

  const currentMonthLabel = getCurrentMonthLabel();
  return {
    status: "unpaid",
    statusText: `BELUM LUNAS (${currentMonthLabel.toUpperCase()})`,
    coverageText,
    monthlyAmount: 10_000,
    lastPaymentDate,
    pendingCount: pendingRows.length,
    pendingAmount,
    recapRows: rows,
  };
}

export type PortalScreenView =
  | "beranda"       // Screen 1
  | "kartu-id"      // Screen 2
  | "status-iuran"  // Screen 3
  | "riwayat"       // Screen 4
  | "pembayaran"    // Screen 5
  | "kuitansi"      // Screen 6
  | "lainnya";      // Menu Drawer/Screen

export function PortalDashboardClient() {
  const supabaseState = useMemo(() => {
    try {
      return { client: getSupabaseBrowserClient() };
    } catch {
      return { client: null };
    }
  }, []);

  const [user, setUser] = useState<PortalUser | null>(null);
  const [isChecking, setIsChecking] = useState(() => Boolean(supabaseState.client));
  const [duesLoading, setDuesLoading] = useState(() => Boolean(supabaseState.client));
  const [duesInfo, setDuesInfo] = useState<DuesStatusInfo>(() => computeDuesStatus([]));
  const [receiptNotice, setReceiptNotice] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // ── SEAMLESS NATIVE-SCREEN VIEW STATE ROUTER ──
  const [activeScreen, setActiveScreen] = useState<PortalScreenView>("beranda");
  const [navHistory, setNavHistory] = useState<PortalScreenView[]>([]);

  // Screen Sub-States
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [selectedYear, setSelectedYear] = useState("all");
  const [selectedPayMethod, setSelectedPayMethod] = useState<"bank" | "qris" | "ewallet">("bank");
  const [showPayDetail, setShowPayDetail] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [copiedIdCard, setCopiedIdCard] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [isEditAddressOpen, setIsEditAddressOpen] = useState(false);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [barcodeTab, setBarcodeTab] = useState<"rekening" | "wa" | "flyer">("rekening");

  const notificationRef = useRef<HTMLDivElement>(null);
  const refreshDataRef = useRef<((force?: boolean) => void) | null>(null);
  const lastRefreshAtRef = useRef(0);
  const unreadCount = notifications.filter((n) => n.unread).length;

  // Navigates to a new screen and preserves back history
  function navigateTo(screen: PortalScreenView) {
    setNavHistory((prev) => [...prev, activeScreen]);
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Back button handler
  function navigateBack() {
    if (navHistory.length > 0) {
      const prevScreen = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, prev.length - 1));
      setActiveScreen(prevScreen);
    } else {
      setActiveScreen("beranda");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Switch direct tab from bottom nav
  function switchTab(screen: "beranda" | "riwayat" | "pembayaran" | "lainnya") {
    if (screen === "beranda") {
      refreshDataRef.current?.();
    }
    if (activeScreen === screen) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setNavHistory([]);
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function markAllNotificationsAsRead() {
    const supabase = supabaseState.client;
    if (!supabase) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    try {
      await supabase.from("portal_notifications").update({ is_read: true }).eq("is_read", false);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const supabase = supabaseState.client;
    if (!supabase) return;
    const client = supabase;

    let mounted = true;
    let profileChannel: ReturnType<typeof client.channel> | null = null;
    let notifChannel: ReturnType<typeof client.channel> | null = null;
    let cleanupFocusListeners: (() => void) | null = null;

    async function loadUserData(userId: string, authEmail?: string, authUser?: { user_metadata?: Record<string, unknown> }) {
      try {
        const cleanEmail = (authEmail || "").toLowerCase().trim();

        // 1. Check Profiles table for display_name
        const { data: profile } = await client
          .from("profiles")
          .select("id, display_name, email, phone, status")
          .eq("id", userId)
          .maybeSingle();

        // 2. Check Roles for admin privileges
        const { data: roleRows } = await client
          .from("user_roles")
          .select("role")
          .eq("user_id", userId);

        const assignedRoles = (roleRows || []).map((r: RoleRow) => r.role);
        const hasAdminRole = assignedRoles.some((role: string) => adminRoles.has(role));
        const hasKnownPengurusEmail = cleanEmail ? knownPengurusEmails.has(cleanEmail) : false;
        const isAdmin = hasAdminRole || hasKnownPengurusEmail;

        // 3 & 4. Resolve resident address using single source of truth (RPC + DB fallback, zero localStorage/hardcoded Colosseum)
        const resolvedAddr = await resolveResidentAddress(client, userId, cleanEmail);
        const resolvedCluster = resolvedAddr.cluster;
        const resolvedBlock = resolvedAddr.blockOrUnit;

        // Display Name resolution
        const metaName = (
          (authUser?.user_metadata?.display_name as string) ||
          (authUser?.user_metadata?.full_name as string) ||
          ""
        ).trim();

        const resolvedDisplayName =
          profile?.display_name?.trim() ||
          resolvedAddr.displayName?.trim() ||
          metaName ||
          cleanEmail.split("@")[0] ||
          "Warga RT 010";

        if (mounted) {
          const blockAddress = formatResidentAddress(resolvedCluster, resolvedBlock);
          setUser({
            id: userId,
            displayName: resolvedDisplayName,
            email: cleanEmail,
            isAdmin,
            blockAddress,
            registrationCluster: resolvedCluster,
            registrationBlock: resolvedBlock,
          });
        }
      } catch (err) {
        console.error("Error loading user data:", err);
      } finally {
        if (mounted) setIsChecking(false);
      }
    }

    async function loadDuesData() {
      try {
        const { data: rows, error } = await client.rpc("get_my_dues_recap");
        if (!mounted) return;

        if (error) {
          console.error("Error loading dues recap:", error);
          setDuesInfo(computeDuesStatus([]));
          return;
        }

        const safeRows = Array.isArray(rows) ? (rows as DuesHistoryRecapRow[]) : [];
        setDuesInfo(computeDuesStatus(safeRows));
      } catch (err) {
        console.error("Error loading dues recap:", err);
        if (mounted) setDuesInfo(computeDuesStatus([]));
      } finally {
        if (mounted) setDuesLoading(false);
      }
    }

    async function loadNotifications(userId: string) {
      try {
        const { data: notifRows } = await client
          .from("portal_notifications")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(20);

        if (mounted && notifRows && notifRows.length > 0) {
          setNotifications((notifRows as DbNotification[]).map(dbNotifToPortal));
        }
      } catch {
        // ignore
      }
    }

    void client.auth.getUser().then(({ data }) => {
      if (!data.user) {
        if (mounted) {
          setIsChecking(false);
          setDuesLoading(false);
        }
        return;
      }
      const userId = data.user.id;
      const userEmail = data.user.email;
      void loadUserData(userId, userEmail, data.user);
      void loadDuesData();
      void loadNotifications(userId);
      if (!mounted) return;

      const profileTopic = `resident-profile-${userId}-${Math.random().toString(36).slice(2, 7)}`;
      profileChannel = client
        .channel(profileTopic)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
          () => void loadUserData(userId, userEmail),
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "resident_registration_requests", filter: `requested_user_id=eq.${userId}` },
          () => void loadUserData(userId, userEmail),
        )
        .subscribe();

      const notifTopic = `portal-notifs-${userId}-${Math.random().toString(36).slice(2, 7)}`;
      notifChannel = client
        .channel(notifTopic)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "portal_notifications", filter: `user_id=eq.${userId}` },
          (payload) => {
            const newNotif = dbNotifToPortal(payload.new as DbNotification);
            setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
          },
        )
        .subscribe();

      const triggerRefresh = (force = false) => {
        if (!mounted) return;
        const now = Date.now();
        if (!force && now - lastRefreshAtRef.current < 1500) return;
        lastRefreshAtRef.current = now;
        void loadUserData(userId, userEmail, data.user);
        void loadDuesData();
      };

      refreshDataRef.current = triggerRefresh;

      const handlePageShow = () => triggerRefresh(true);
      const handleFocus = () => triggerRefresh(false);
      const handleVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          triggerRefresh(false);
        }
      };

      window.addEventListener("pageshow", handlePageShow);
      window.addEventListener("focus", handleFocus);
      document.addEventListener("visibilitychange", handleVisibilityChange);

      cleanupFocusListeners = () => {
        window.removeEventListener("pageshow", handlePageShow);
        window.removeEventListener("focus", handleFocus);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    });

    return () => {
      mounted = false;
      refreshDataRef.current = null;
      cleanupFocusListeners?.();
      if (profileChannel) void client.removeChannel(profileChannel);
      if (notifChannel) void client.removeChannel(notifChannel);
    };
  }, [supabaseState.client]);

  const displayName = isChecking
    ? "Memuat Akun..."
    : user
      ? user.displayName
      : "Warga RT 010";
  const userCluster = user?.registrationCluster || "";
  const userBlock = user?.registrationBlock || "";
  const userShortId = user?.id ? user.id.replace(/-/g, "").slice(0, 4).toUpperCase() : "0000";
  const residentId = `CGV-010-${userShortId}`;
  const fullAddress = isChecking
    ? "Memuat alamat..."
    : formatResidentAddress(userCluster, userBlock);

  const currentMonthLabel = getCurrentMonthLabel();

  // Helper to open latest verified receipt
  function openLatestReceipt() {
    const latestVerified = [...duesInfo.recapRows]
      .filter((r) => r.verification_status === "verified")
      .sort((a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime())[0];

    if (!latestVerified) {
      setReceiptNotice(
        "Belum ada kuitansi pembayaran terverifikasi. Lakukan pembayaran iuran terlebih dahulu.",
      );
      window.setTimeout(() => setReceiptNotice(null), 4000);
      return;
    }

    setReceiptNotice(null);
    setReceiptData({
      name: displayName,
      cluster: userCluster,
      blockOrUnit: userBlock,
      residentId,
      monthPeriod: latestVerified.period_label || `Periode ${latestVerified.period_count} Bulan`,
      paymentDate: formatPaymentDate(latestVerified.paid_at),
      amount: Number(latestVerified.amount || 0),
      paymentMethod: formatPaymentMethod(latestVerified.method),
      referenceNo: latestVerified.reference_no || latestVerified.payment_id.slice(0, 10).toUpperCase(),
    });
    navigateTo("kuitansi");
  }

  function handleShareIdCard() {
    const text = `KARTU IURAN DIGITAL RT 010 / RW 021 Cipta Green Ville\nNama: ${displayName}\nAlamat: ${fullAddress}\nID Warga: ${residentId}\nNo. KK: 3271010101010012`;
    if (navigator.share) {
      navigator.share({ title: `Kartu Iuran Digital - ${displayName}`, text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      setCopiedIdCard(true);
      setTimeout(() => setCopiedIdCard(false), 2500);
    }
  }

  function handleCopyRekening() {
    navigator.clipboard.writeText("2120289830");
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2500);
  }

  function handleConfirmWA() {
    const text = `Halo Pak Niko (Bendahara RT 010 Cipta Green Ville), saya ingin konfirmasi pembayaran iuran RT:\n\n` +
      `Nama: ${displayName}\n` +
      `Unit: ${fullAddress}\n` +
      `ID Warga: ${residentId}\n` +
      `Periode: ${currentMonthLabel}\n` +
      `Nominal: Rp ${duesInfo.monthlyAmount.toLocaleString("id-ID")}\n` +
      `Transfer Ke: Bank BNI 2120289830 a.n RT 10 RW 21 TEMBESI SAGULUNG BATAM\n` +
      `Metode: ${selectedPayMethod === "bank" ? "Transfer Bank BNI" : selectedPayMethod === "qris" ? "QRIS" : "E-Wallet"}\n\n` +
      `Berikut bukti transfernya. Mohon diverifikasi. Terima kasih!`;
    const waUrl = `https://wa.me/6281266103715?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank");
  }

  function handleShareReceipt() {
    if (!receiptData) return;
    const text = `*KUITANSI PEMBAYARAN IURAN RT 010 / RW 021*\n\n` +
      `Nama: ${receiptData.name}\n` +
      `Blok / No: ${receiptData.cluster} ${receiptData.blockOrUnit}\n` +
      `ID Warga: ${receiptData.residentId}\n` +
      `Bulan: ${receiptData.monthPeriod}\n` +
      `Tanggal: ${receiptData.paymentDate}\n` +
      `Jumlah: ${formatRupiah(receiptData.amount)}\n` +
      `Metode: ${receiptData.paymentMethod}\n` +
      `No. Ref: ${receiptData.referenceNo}\n\n` +
      `_Terima kasih atas pembayaran iuran RT 010 / RW 021 Cipta Green Ville._`;

    if (navigator.share) {
      navigator.share({ title: "Kuitansi Iuran CGV10", text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2500);
    }
  }

  function handlePrintPdf() {
    setDownloadingPdf(true);
    setTimeout(() => {
      window.print();
      setDownloadingPdf(false);
    }, 300);
  }

  const verifiedRows = duesInfo.recapRows.filter((r) => r.verification_status === "verified");
  const hasRealVerifiedData = verifiedRows.length > 0;
  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    for (const row of duesInfo.recapRows) {
      years.add(getPaymentYear(row));
    }
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [duesInfo.recapRows]);
  const filteredRecapRows = useMemo(
    () =>
      selectedYear === "all"
        ? duesInfo.recapRows
        : duesInfo.recapRows.filter((row) => getPaymentYear(row) === selectedYear),
    [duesInfo.recapRows, selectedYear],
  );
  const duesBadgeIcon: PortalIconName = duesLoading
    ? "wallet"
    : duesInfo.status === "lunas"
      ? "checkCircle"
      : duesInfo.status === "no_data"
        ? "wallet"
        : "info";
  const duesHeadline = duesLoading
    ? "MEMUAT..."
    : duesInfo.status === "lunas"
      ? "LUNAS"
      : duesInfo.status === "pending"
        ? "MENUNGGU VERIFIKASI"
        : duesInfo.status === "unpaid"
          ? "BELUM LUNAS"
          : "BELUM ADA PEMBAYARAN";
  const duesSubline = duesLoading
    ? "Menyinkronkan data iuran..."
    : duesInfo.status === "lunas"
      ? duesInfo.coverageText
        ? `s/d ${duesInfo.coverageText}`
        : "Terverifikasi"
      : duesInfo.status === "pending"
        ? `${duesInfo.pendingCount} pembayaran (${formatRupiah(duesInfo.pendingAmount)})`
        : duesInfo.status === "unpaid"
          ? duesInfo.coverageText
            ? `Terakhir s/d ${duesInfo.coverageText}`
            : `Periode ${currentMonthLabel}`
          : "Belum ada catatan iuran";
  const lastPaymentLabel = duesLoading ? "-" : duesInfo.lastPaymentDate || "Belum ada";

  return (
    <div className="min-h-[100dvh] bg-[#efeae0] text-[#1a1a1a] font-sans flex justify-center selection:bg-[#f2e5bd]">
      <PortalSplashScreen />

      {/* ── CENTRAL APP SHELL CONTAINER ── */}
      <div className="relative flex min-h-[100dvh] w-full max-w-[440px] flex-col bg-[#f8f5f0] pb-24 sm:my-5 sm:min-h-[calc(100dvh-2.5rem)] sm:overflow-x-clip sm:rounded-[2rem] sm:border sm:border-[#ded4c4] sm:shadow-[0_24px_80px_rgba(0,61,52,0.14)]">
        
        {/* ========================================================================= */}
        {/* ── SCREEN 1: BERANDA (HOME SCREEN) ────────────────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "beranda" && (
          <div className="flex-1 animate-in fade-in duration-150">
            {/* Top Emerald App Bar */}
            <header className="sticky top-0 z-40 border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3 text-white shadow-sm sm:rounded-t-[2rem]">
              <div className="flex items-center justify-between gap-2">
                {/* Left: Drawer Menu */}
                <button
                  type="button"
                  onClick={() => navigateTo("lainnya")}
                  aria-label="Menu Aplikasi"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/18 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2e5bd]"
                >
                  <PortalIcon name="menu" className="h-5 w-5" />
                </button>

                {/* Center: CGV10 Mark & RT 010 / RW 021 */}
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/12 p-1.5 shadow-sm backdrop-blur-sm">
                    <Image
                      src="/assets/brand/cgv10-mark.svg"
                      alt="CGV10"
                      width={26}
                      height={26}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="text-left">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2e5bd] leading-none">
                      RT 010 / RW 021
                    </p>
                    <h1 className="mt-1 text-xs font-bold tracking-tight text-white leading-none">
                      Cipta Green Ville
                    </h1>
                  </div>
                </div>

                {/* Right: Notification Bell */}
                <div className="relative" ref={notificationRef}>
                  <button
                    type="button"
                    aria-label="Notifikasi Warga"
                    onClick={() => setShowNotifications((prev) => !prev)}
                    className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/18 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2e5bd]"
                  >
                    <PortalIcon name="bell" className="h-5 w-5" />
                    {unreadCount > 0 && (
                      <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#d4af37] animate-pulse ring-2 ring-[#003d34]" />
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 top-12 z-50 w-76 rounded-2xl border border-[#ded4c4] bg-white p-3.5 shadow-[0_20px_50px_rgba(0,61,52,0.2)] text-[#1a1a1a] animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-between border-b border-[#efeae0] pb-2.5">
                        <span className="text-xs font-bold text-[#003d34]">Notifikasi Warga</span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsAsRead}
                            className="cursor-pointer text-[11px] font-semibold text-[#003d34] hover:underline"
                          >
                            Tandai dibaca
                          </button>
                        )}
                      </div>
                      <div className="mt-2.5 space-y-2 max-h-60 overflow-y-auto">
                        {notifications.length > 0 ? (
                          notifications.map((item) => (
                            <div
                              key={item.id}
                              className={`flex items-start gap-2.5 rounded-xl p-2.5 text-xs ${
                                item.unread
                                  ? "border border-[#003d34]/15 bg-[#e4f0ed]/75 text-[#002d27]"
                                  : "bg-[#f8f5f0] text-[#5f6f67]"
                              }`}
                            >
                              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#003d34] shadow-xs">
                                <PortalIcon name={notifTypeIconName(item.type)} className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="block font-bold text-[#1a1a1a]">{item.title}</span>
                                <p className="mt-0.5 text-[11px] leading-4 text-[#5f6f67]">{item.message}</p>
                                <span className="mt-1 block text-[10px] text-[#5f6f67]/80">{item.time}</span>
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="py-5 text-center text-xs text-[#5f6f67]">Belum ada notifikasi baru.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </header>

            <div className="space-y-3.5 p-4">
              {/* Entrance Gate Photo Banner */}
              <div className="relative h-36 w-full overflow-hidden rounded-[1.35rem] border border-[#ded4c4]/60 bg-[#002d27] shadow-sm">
                <Image
                  src="/images/cgv-splash-bg.jpg"
                  alt="Pintu Gerbang Cipta Green Ville"
                  fill
                  className="object-cover"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#00241e]/85 via-[#00241e]/20 to-transparent" />
                <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 text-white">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2e5bd]">
                      Portal Digital Warga
                    </p>
                    <span className="text-xs font-bold tracking-tight drop-shadow">
                      Asri, Bersih &amp; Harmonis
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[10px] font-semibold backdrop-blur-md">
                    <PortalIcon name="mapPin" className="h-3 w-3 text-[#f2e5bd]" />
                    <span>Tembesi Sagulung</span>
                  </span>
                </div>
              </div>

              {/* Resident Greeting Card */}
              <div className="flex items-center gap-3 rounded-2xl border border-[#ded4c4]/80 bg-white p-3.5 shadow-[0_8px_24px_rgba(0,61,52,0.06)]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#003d34] to-[#005e50] text-base font-bold text-[#f2e5bd] shadow-sm ring-2 ring-[#d4af37]/35">
                  {displayName.charAt(0).toUpperCase() || "W"}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5f6f67]">
                    Selamat Datang
                  </span>
                  <h2 className="mt-0.5 truncate text-base font-bold tracking-tight text-[#1a1a1a]">
                    {displayName}
                  </h2>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#003d34]">
                    <PortalIcon name="mapPin" className="h-3.5 w-3.5 shrink-0 text-[#003d34]" />
                    <span className="truncate">{fullAddress}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditAddressOpen(true)}
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#003d34]/15 bg-[#e4f0ed] px-3 py-1.5 text-xs font-bold text-[#003d34] transition-colors hover:bg-[#003d34] hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34]"
                  title="Sesuaikan Alamat Unit Rumah Anda"
                >
                  <PortalIcon name="edit" className="h-3.5 w-3.5" />
                  <span>Ubah</span>
                </button>
              </div>

              {/* Quick Access 4-Tile Strip */}
              <div className="grid grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo("pembayaran")}
                  className="group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#ded4c4]/80 bg-white px-2 py-3 text-center shadow-[0_4px_14px_rgba(0,61,52,0.04)] transition-all hover:border-[#003d34]/35 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34] transition-colors group-hover:bg-[#003d34] group-hover:text-[#f2e5bd]">
                    <PortalIcon name="wallet" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-bold text-[#1a1a1a]">Bayar</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo("riwayat")}
                  className="group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#ded4c4]/80 bg-white px-2 py-3 text-center shadow-[0_4px_14px_rgba(0,61,52,0.04)] transition-all hover:border-[#003d34]/35 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34] transition-colors group-hover:bg-[#003d34] group-hover:text-[#f2e5bd]">
                    <PortalIcon name="history" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-bold text-[#1a1a1a]">Riwayat</span>
                </button>

                <Link
                  href="/layanan/"
                  className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#ded4c4]/80 bg-white px-2 py-3 text-center shadow-[0_4px_14px_rgba(0,61,52,0.04)] transition-all hover:border-[#003d34]/35 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d] transition-colors group-hover:bg-[#d4af37] group-hover:text-[#1a1a1a]">
                    <PortalIcon name="fileText" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-bold text-[#1a1a1a]">Layanan</span>
                </Link>

                <Link
                  href="/kerohanian/"
                  className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#ded4c4]/80 bg-white px-2 py-3 text-center shadow-[0_4px_14px_rgba(0,61,52,0.04)] transition-all hover:border-[#003d34]/35 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d] transition-colors group-hover:bg-[#d4af37] group-hover:text-[#1a1a1a]">
                    <PortalIcon name="bookOpen" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-bold text-[#1a1a1a]">Kerohanian</span>
                </Link>
              </div>

              {/* Card 1: Kartu Iuran Digital Mini */}
              <ResidentIdCardMini
                displayName={displayName}
                cluster={userCluster}
                blockOrUnit={userBlock}
                residentId={residentId}
                onClick={() => navigateTo("kartu-id")}
              />

              {/* Card 2: Status Iuran Card */}
              <div
                onClick={() => navigateTo("status-iuran")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && navigateTo("status-iuran")}
                className="group cursor-pointer rounded-2xl border border-[#ded4c4]/80 bg-white p-4 shadow-[0_6px_20px_rgba(0,61,52,0.05)] transition-all hover:border-[#003d34]/40 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        duesLoading
                          ? "bg-[#f8f5f0] text-[#5f6f67]"
                          : duesInfo.status === "lunas"
                            ? "bg-[#e4f0ed] text-[#003d34]"
                            : duesInfo.status === "pending"
                              ? "bg-[#f2e5bd]/75 text-[#8c680a]"
                              : duesInfo.status === "unpaid"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-[#f8f5f0] text-[#5f6f67]"
                      }`}
                    >
                      <PortalIcon name={duesBadgeIcon} className="h-6 w-6" active={!duesLoading} />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#5f6f67]">
                        Status Iuran
                      </span>
                      <span
                        className={`mt-0.5 block text-sm font-extrabold leading-tight ${
                          duesLoading
                            ? "text-[#5f6f67]"
                            : duesInfo.status === "lunas"
                              ? "text-[#003d34]"
                              : duesInfo.status === "pending"
                                ? "text-[#8c680a]"
                                : duesInfo.status === "unpaid"
                                  ? "text-rose-700"
                                  : "text-[#1a1a1a]"
                        }`}
                      >
                        {duesHeadline}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] font-semibold text-[#5f6f67] leading-tight">
                        {duesSubline}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 text-right">
                    <div className="space-y-1">
                      <div>
                        <span className="block text-[10px] text-[#5f6f67]">Iuran / Bulan</span>
                        <span className="text-xs font-extrabold tabular-nums text-[#1a1a1a]">
                          Rp {duesInfo.monthlyAmount.toLocaleString("id-ID")}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#5f6f67]">Terakhir Bayar</span>
                        <span className="text-[11px] font-semibold text-[#1a1a1a]">
                          {lastPaymentLabel}
                        </span>
                      </div>
                    </div>
                    <PortalIcon
                      name="chevronRight"
                      className="h-4 w-4 text-[#5f6f67] transition-transform group-hover:translate-x-0.5 group-hover:text-[#003d34]"
                    />
                  </div>
                </div>
              </div>

              {/* Official Bank Account Announcement Banner */}
              <div
                onClick={() => navigateTo("pembayaran")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && navigateTo("pembayaran")}
                className="group cursor-pointer overflow-hidden rounded-2xl border border-[#d4af37]/35 bg-gradient-to-br from-[#002d27] via-[#003d34] to-[#085247] p-4 text-white shadow-sm transition-all hover:border-[#d4af37]/60 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#f2e5bd]">
                    <PortalIcon name="megaphone" className="h-5 w-5" active />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#d4af37] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#1a1a1a]">
                        Info Warga
                      </span>
                      <span className="text-xs font-bold text-[#f2e5bd]">
                        Rekening Resmi RT 10
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/90">
                      Bank BNI{" "}
                      <strong className="font-mono tracking-wider text-white">2120289830</strong>{" "}
                      a.n RT 10 RW 21. Iuran{" "}
                      <strong className="tabular-nums text-[#f2e5bd]">Rp 10.000</strong> / KK / bulan.
                    </p>
                    <div className="mt-2.5 flex items-center justify-between border-t border-white/12 pt-2 text-[11px] font-semibold text-[#f2e5bd]">
                      <span className="inline-flex items-center gap-1 transition-transform group-hover:translate-x-0.5">
                        <span>Bayar Iuran &amp; Barcode QR</span>
                        <PortalIcon name="chevronRight" className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[10px] text-white/70">Melayani Dengan Hati</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── SCREEN 2: KARTU IURAN DIGITAL (FULL VIEW) ──────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "kartu-id" && (
          <div className="flex-1 bg-white animate-in fade-in duration-150 sm:rounded-t-[2rem]">
            {/* Top Bar with Back Button */}
            <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white shadow-sm sm:rounded-t-[2rem]">
              <button
                type="button"
                onClick={navigateBack}
                className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-[#f2e5bd]"
              >
                <PortalIcon name="arrowLeft" className="h-5 w-5" />
                <span>Kartu Iuran Digital</span>
              </button>
              <div className="w-6" />
            </header>

            {/* Card Body */}
            <div className="p-5 text-[#1a1a1a] space-y-3">
              {/* Card Header: Logo & RT Info */}
              <div className="flex items-center justify-between pb-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#ded4c4] bg-[#f8f5f0] p-1.5">
                    <Image
                      src="/assets/brand/cgv10-mark.svg"
                      alt="CGV10"
                      width={28}
                      height={28}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#003d34] leading-none">
                      CIPTA
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold uppercase tracking-wider text-[#5f6f67] leading-none">
                      GREEN VILLE
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#1a1a1a] leading-tight">
                    RT 010 / RW 021
                  </p>
                  <p className="text-[10px] font-medium text-[#5f6f67] leading-tight">
                    Cipta Green Ville
                  </p>
                </div>
              </div>

              {/* Banner with Avatar */}
              <div className="relative mt-2 flex flex-col items-center justify-center pt-2">
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#002d27] to-[#004a3f] text-2xl font-bold text-[#f2e5bd] shadow-md ring-4 ring-[#d4af37]/30">
                  {displayName.charAt(0).toUpperCase() || "W"}
                </div>

                <h3 className="mt-3 text-lg font-bold text-[#1a1a1a] leading-tight">
                  {displayName}
                </h3>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5f6f67]">
                  <PortalIcon name="mapPin" className="h-3.5 w-3.5 text-[#003d34]" />
                  <span>{fullAddress}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setIsEditAddressOpen(true)}
                  className="mt-2 inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#003d34]/15 bg-[#e4f0ed] px-3 py-1 text-[11px] font-bold text-[#003d34] transition-colors hover:bg-[#003d34] hover:text-white"
                >
                  <PortalIcon name="edit" className="h-3.5 w-3.5" />
                  <span>Ubah Alamat Unit</span>
                </button>
              </div>

              {/* Grid ID Warga & No. KK */}
              <div className="mt-4 grid grid-cols-2 gap-4 border-t border-b border-slate-100 py-3 text-center">
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-slate-400">ID Warga</span>
                  <span className="text-xs font-extrabold text-slate-900 font-mono">{residentId}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-slate-400">No. KK</span>
                  <span className="text-xs font-extrabold text-slate-900 font-mono">3271010101010012</span>
                </div>
              </div>

              {/* Large Clean QR Code */}
              <div className="my-4 flex flex-col items-center justify-center">
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <svg className="h-32 w-32 text-slate-950" viewBox="0 0 100 100" fill="currentColor">
                    <rect x="10" y="10" width="26" height="26" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
                    <rect x="18" y="18" width="10" height="10" rx="2" fill="currentColor" />
                    <rect x="64" y="10" width="26" height="26" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
                    <rect x="72" y="18" width="10" height="10" rx="2" fill="currentColor" />
                    <rect x="10" y="64" width="26" height="26" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
                    <rect x="18" y="72" width="10" height="10" rx="2" fill="currentColor" />
                    
                    <rect x="42" y="12" width="6" height="6" rx="1.5" />
                    <rect x="52" y="12" width="6" height="6" rx="1.5" />
                    <rect x="42" y="24" width="6" height="6" rx="1.5" />
                    <rect x="52" y="32" width="6" height="6" rx="1.5" />
                    <rect x="12" y="44" width="6" height="6" rx="1.5" />
                    <rect x="24" y="44" width="6" height="6" rx="1.5" />
                    <rect x="36" y="44" width="6" height="6" rx="1.5" />
                    <rect x="48" y="44" width="6" height="6" rx="1.5" />
                    <rect x="60" y="44" width="6" height="6" rx="1.5" />
                    <rect x="72" y="44" width="6" height="6" rx="1.5" />
                    <rect x="84" y="44" width="6" height="6" rx="1.5" />
                    <rect x="44" y="56" width="6" height="6" rx="1.5" />
                    <rect x="56" y="56" width="6" height="6" rx="1.5" />
                    <rect x="68" y="56" width="6" height="6" rx="1.5" />
                    <rect x="80" y="56" width="6" height="6" rx="1.5" />
                    <rect x="44" y="68" width="6" height="6" rx="1.5" />
                    <rect x="56" y="68" width="6" height="6" rx="1.5" />
                    <rect x="68" y="68" width="6" height="6" rx="1.5" />
                    <rect x="80" y="68" width="6" height="6" rx="1.5" />
                    <rect x="44" y="80" width="6" height="6" rx="1.5" />
                    <rect x="56" y="80" width="6" height="6" rx="1.5" />
                    <rect x="68" y="80" width="6" height="6" rx="1.5" />
                    <rect x="80" y="80" width="6" height="6" rx="1.5" />
                  </svg>
                </div>
              </div>

              {/* Bottom Wave with Leaves & Slogan */}
              <div className="relative -mx-5 overflow-hidden bg-gradient-to-r from-emerald-800 to-[#00473e] px-4 py-4 text-center text-white">
                <div className="flex items-center justify-center gap-1.5 opacity-90 mb-1">
                  <svg className="h-4 w-4 text-emerald-300" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66l.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z"/>
                  </svg>
                </div>
                <p className="text-xs font-medium italic tracking-wide text-emerald-100 font-serif">
                  &ldquo;Bersama Membangun Lingkungan yang Lebih Baik&rdquo;
                </p>
              </div>

              {/* Action Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleShareIdCard}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#003d34] py-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#002d27]"
                >
                  <PortalIcon name="share" className="h-4 w-4" />
                  <span>{copiedIdCard ? "Tersalin ke Clipboard!" : "Bagikan Kartu"}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── SCREEN 3: STATUS IURAN ─────────────────────────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "status-iuran" && (
          <div className="flex-1 animate-in fade-in duration-150">
            {/* Top Bar with Back Button */}
            <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white shadow-sm sm:rounded-t-[2rem]">
              <button
                type="button"
                onClick={navigateBack}
                className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-[#f2e5bd]"
              >
                <PortalIcon name="arrowLeft" className="h-5 w-5" />
                <span>Status Iuran</span>
              </button>
              <div className="w-6" />
            </header>

            <div className="p-4 space-y-3.5">
              {/* Top Hero Pill */}
              <div
                className={`flex items-center gap-3 rounded-2xl border p-4 text-white shadow-md ${
                  duesLoading
                    ? "border-white/15 bg-gradient-to-r from-[#2c3d39] to-[#3e524d]"
                    : duesInfo.status === "lunas"
                      ? "border-[#d4af37]/30 bg-gradient-to-r from-[#002d27] via-[#003d34] to-[#075247]"
                      : duesInfo.status === "pending"
                        ? "border-[#d4af37]/50 bg-gradient-to-r from-[#7c590a] via-[#966c0d] to-[#b28112]"
                        : duesInfo.status === "unpaid"
                          ? "border-rose-300/30 bg-gradient-to-r from-rose-700 via-rose-600 to-rose-700"
                          : "border-white/15 bg-gradient-to-r from-[#1f2f2c] via-[#2b3f3b] to-[#3a504b]"
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm ${
                    duesInfo.status === "lunas"
                      ? "bg-[#f2e5bd] text-[#003d34]"
                      : duesInfo.status === "pending"
                        ? "bg-[#fcf7e8] text-[#8c680a]"
                        : duesInfo.status === "unpaid"
                          ? "bg-white text-rose-700"
                          : "bg-white/15 text-[#f2e5bd]"
                  }`}
                >
                  <PortalIcon name={duesBadgeIcon} className="h-6 w-6" active={!duesLoading} />
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2e5bd]">
                    Status Pembayaran
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold tracking-wide uppercase leading-tight">
                    {duesLoading
                      ? "MEMUAT DATA IURAN..."
                      : duesInfo.status === "lunas"
                        ? `IURAN LUNAS S/D ${(duesInfo.coverageText || "").toUpperCase()}`
                        : duesInfo.status === "pending"
                          ? `${duesInfo.pendingCount} PEMBAYARAN MENUNGGU VERIFIKASI`
                          : duesInfo.status === "unpaid"
                            ? `BELUM LUNAS (${currentMonthLabel.toUpperCase()})`
                            : "BELUM ADA CATATAN IURAN"}
                  </h3>
                </div>
              </div>

              {/* 2-Column Stat Box */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#ded4c4]/80 bg-white p-4 shadow-sm">
                <div>
                  <span className="block text-[11px] font-semibold text-[#5f6f67]">
                    Iuran Bulanan
                  </span>
                  <p className="mt-1 text-sm font-extrabold tabular-nums text-[#1a1a1a]">
                    Rp {duesInfo.monthlyAmount.toLocaleString("id-ID")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] font-semibold text-[#5f6f67]">
                    Terakhir Bayar
                  </span>
                  <p className="mt-1 text-sm font-extrabold text-[#1a1a1a]">
                    {lastPaymentLabel}
                  </p>
                </div>
              </div>

              {/* Iuran Bulan Ini Callout Card */}
              <div className="space-y-3 rounded-2xl border border-[#ded4c4]/80 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3 text-[#1a1a1a]">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                    <PortalIcon name="calendar" className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <span className="block text-[11px] font-semibold text-[#5f6f67]">
                      Iuran bulan ini ({currentMonthLabel})
                    </span>
                    <span className="text-sm font-extrabold tabular-nums text-[#1a1a1a]">
                      Rp {duesInfo.monthlyAmount.toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo("pembayaran")}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#003d34] py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#002d27] active:scale-[0.985]"
                >
                  <span>Bayar Sekarang</span>
                  <PortalIcon name="chevronRight" className="h-4 w-4" />
                </button>
              </div>

              {receiptNotice && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-[#d4af37]/45 bg-[#fcf7e8] p-3 text-xs text-[#5c4509]">
                  <PortalIcon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-[#8c680a]" />
                  <span>{receiptNotice}</span>
                </div>
              )}

              {/* 4 Action Buttons Grid */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo("pembayaran")}
                  className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[#ded4c4]/80 bg-white p-3.5 shadow-sm transition-all hover:border-[#003d34]/40"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34] transition-transform group-hover:scale-105">
                    <PortalIcon name="wallet" className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-[#1a1a1a]">Bayar Iuran</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo("riwayat")}
                  className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[#ded4c4]/80 bg-white p-3.5 shadow-sm transition-all hover:border-[#003d34]/40"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34] transition-transform group-hover:scale-105">
                    <PortalIcon name="history" className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-[#1a1a1a]">Riwayat Iuran</span>
                </button>

                <button
                  type="button"
                  onClick={openLatestReceipt}
                  className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[#ded4c4]/80 bg-white p-3.5 shadow-sm transition-all hover:border-[#003d34]/40"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d] transition-transform group-hover:scale-105">
                    <PortalIcon name="receipt" className="h-5 w-5" />
                  </div>
                  <div className="text-center">
                    <span className="block text-xs font-bold text-[#1a1a1a]">Kuitansi</span>
                    {!duesLoading && !hasRealVerifiedData && (
                      <span className="block text-[10px] font-medium text-[#5f6f67]">Belum ada</span>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo("riwayat")}
                  className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[#ded4c4]/80 bg-white p-3.5 shadow-sm transition-all hover:border-[#003d34]/40"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d] transition-transform group-hover:scale-105">
                    <PortalIcon name="chart" className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-[#1a1a1a]">Rekap Iuran</span>
                </button>
              </div>

              {/* Bottom Info Card */}
              <div className="space-y-2 rounded-2xl border border-[#ded4c4]/80 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                    <PortalIcon name="user" className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-semibold uppercase text-[#5f6f67]">
                      Status Warga
                    </span>
                    <span className="text-xs font-bold text-[#003d34]">
                      Aktif
                    </span>
                  </div>
                </div>

                <div className="border-t border-[#efeae0] pt-2 text-[11px] text-[#5f6f67]">
                  <span className="font-semibold text-[#1a1a1a]">Keterangan: </span>
                  <span>
                    {duesLoading
                      ? "Sedang memuat catatan iuran rumah Anda dari sistem RT."
                      : duesInfo.status === "lunas"
                        ? `Iuran RT terbayar sampai ${duesInfo.coverageText}.`
                        : duesInfo.status === "pending"
                          ? `Pembayaran sebesar ${formatRupiah(duesInfo.pendingAmount)} sedang diverifikasi bendahara RT.`
                          : duesInfo.status === "unpaid"
                            ? duesInfo.coverageText
                              ? `Cakupan terakhir s/d ${duesInfo.coverageText}. Silakan lanjutkan pembayaran untuk periode ${currentMonthLabel}.`
                              : `Terdapat tagihan iuran untuk unit ${fullAddress}.`
                            : `Belum ada catatan pembayaran iuran untuk unit ${fullAddress}.`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── SCREEN 4: RIWAYAT IURAN ────────────────────────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "riwayat" && (
          <div className="flex-1 bg-white animate-in fade-in duration-150 sm:rounded-t-[2rem]">
            {/* Top Bar with Back Button */}
            <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white shadow-sm sm:rounded-t-[2rem]">
              <button
                type="button"
                onClick={navigateBack}
                className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-[#f2e5bd]"
              >
                <PortalIcon name="arrowLeft" className="h-5 w-5" />
                <span>Riwayat Iuran</span>
              </button>
              <div className="w-6" />
            </header>

            <div className="p-4 space-y-3">
              {/* Year Dropdown Selector */}
              <div className="flex items-center justify-between">
                <div className="relative inline-block">
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="appearance-none rounded-xl border border-[#ded4c4] bg-[#f8f5f0] px-3.5 py-2 pr-8 text-xs font-bold text-[#1a1a1a] outline-none focus:border-[#003d34]"
                  >
                    <option value="all">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                  <PortalIcon
                    name="chevronDown"
                    className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-[#5f6f67]"
                  />
                </div>
                <span className="text-[11px] font-semibold text-[#5f6f67]">
                  {duesLoading ? "Memuat..." : `${filteredRecapRows.length} catatan`}
                </span>
              </div>

              {/* Table Header: Periode | Status | Tanggal Bayar */}
              <div className="grid grid-cols-12 border-b border-[#ded4c4] pb-2 px-1 text-[11px] font-bold text-[#5f6f67]">
                <div className="col-span-4">Periode</div>
                <div className="col-span-4 text-center">Status</div>
                <div className="col-span-4 text-right">Tanggal Bayar</div>
              </div>

              {/* Rows List */}
              <div className="divide-y divide-[#efeae0]">
                {duesLoading ? (
                  <div className="py-10 text-center text-xs font-medium text-[#5f6f67]">
                    Memuat riwayat iuran...
                  </div>
                ) : filteredRecapRows.length > 0 ? (
                  filteredRecapRows.map((row) => {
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
                          setReceiptData({
                            name: displayName,
                            cluster: userCluster,
                            blockOrUnit: userBlock,
                            residentId,
                            monthPeriod: periodLabel,
                            paymentDate: dateLabel,
                            amount: Number(row.amount || 0),
                            paymentMethod: formatPaymentMethod(row.method),
                            referenceNo: row.reference_no || row.payment_id.slice(0, 10).toUpperCase(),
                          });
                          navigateTo("kuitansi");
                        }}
                        role={isVerified ? "button" : undefined}
                        tabIndex={isVerified ? 0 : undefined}
                        className={`grid grid-cols-12 items-center py-3 px-1 text-xs transition-colors ${
                          isVerified
                            ? "cursor-pointer hover:bg-[#f8f5f0] active:bg-[#efeae0]"
                            : ""
                        }`}
                      >
                        <div className="col-span-4 min-w-0">
                          <span className="block truncate font-semibold text-[#1a1a1a]">
                            {periodLabel}
                          </span>
                          <span className="block text-[10px] text-[#5f6f67] tabular-nums">
                            {formatRupiah(Number(row.amount || 0))}
                          </span>
                        </div>
                        <div className="col-span-4 flex justify-center">
                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#003d34]/20 bg-[#e4f0ed] px-2 py-0.5 text-[10px] font-bold text-[#003d34]">
                              <PortalIcon name="check" className="h-3 w-3" />
                              Lunas
                            </span>
                          ) : isPending ? (
                            <span className="rounded-full border border-[#d4af37]/40 bg-[#fcf7e8] px-2 py-0.5 text-[10px] font-bold text-[#8c680a]">
                              Verifikasi
                            </span>
                          ) : isRejected ? (
                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Ditolak
                            </span>
                          ) : (
                            <span className="rounded-full border border-[#ded4c4] bg-[#f8f5f0] px-2 py-0.5 text-[10px] font-semibold text-[#5f6f67]">
                              Batal
                            </span>
                          )}
                        </div>
                        <div className="col-span-4 flex items-center justify-end gap-1 text-right text-[11px] font-medium text-[#5f6f67]">
                          <span>{dateLabel}</span>
                          {isVerified && (
                            <PortalIcon name="chevronRight" className="h-3.5 w-3.5 text-[#5f6f67]" />
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="my-4 rounded-2xl border border-[#ded4c4]/80 bg-[#f8f5f0] p-6 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e4f0ed] text-[#003d34]">
                      <PortalIcon name="receipt" className="h-6 w-6" />
                    </div>
                    <h4 className="mt-3 text-sm font-bold text-[#1a1a1a]">
                      Belum Ada Riwayat Iuran
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#5f6f67]">
                      Unit {fullAddress} belum memiliki catatan pembayaran iuran
                      {selectedYear !== "all" ? ` di tahun ${selectedYear}` : ""}.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateTo("pembayaran")}
                      className="mt-4 inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#003d34] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#002d27]"
                    >
                      <span>Bayar Iuran Sekarang</span>
                      <PortalIcon name="chevronRight" className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── SCREEN 5: PEMBAYARAN IURAN ─────────────────────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "pembayaran" && (
          <div className="flex-1 animate-in fade-in duration-150">
            {/* Top Bar with Back Button */}
            <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white shadow-sm sm:rounded-t-[2rem]">
              <button
                type="button"
                onClick={() => {
                  if (showPayDetail) setShowPayDetail(false);
                  else navigateBack();
                }}
                className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-[#f2e5bd]"
              >
                <PortalIcon name="arrowLeft" className="h-5 w-5" />
                <span>{showPayDetail ? "Pilih Metode" : "Pembayaran Iuran"}</span>
              </button>
              <div className="w-6" />
            </header>

            <div className="p-4 space-y-4">
              {!showPayDetail ? (
                <>
                  {/* Notice Banner */}
                  <div className="flex items-center gap-3 rounded-2xl border border-[#003d34]/15 bg-[#e4f0ed] p-3.5 text-[#002d27] shadow-sm">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#003d34] text-[#f2e5bd]">
                      <PortalIcon name="shield" className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-semibold leading-snug">
                      Pastikan data unit rumah sudah sesuai sebelum melakukan pembayaran.
                    </p>
                  </div>

                  {/* Summary Amount Block */}
                  <div className="rounded-2xl border border-[#ded4c4]/80 bg-white p-5 text-center shadow-sm">
                    <span className="text-xs font-semibold text-[#5f6f67]">
                      Iuran Bulanan
                    </span>
                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#1a1a1a]">
                      Rp {duesInfo.monthlyAmount.toLocaleString("id-ID")}
                    </div>
                    <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#ded4c4] bg-[#f8f5f0] px-3 py-1 text-xs font-bold text-[#003d34]">
                      <PortalIcon name="calendar" className="h-3.5 w-3.5" />
                      <span>Periode : {currentMonthLabel}</span>
                    </div>
                  </div>

                  {/* Methods List */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[#5f6f67]">
                      Metode Pembayaran
                    </h4>

                    {/* Transfer Bank */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPayMethod("bank");
                        setShowPayDetail(true);
                      }}
                      className={`group flex w-full cursor-pointer items-center justify-between rounded-2xl border bg-white p-4 text-left shadow-sm transition-all ${
                        selectedPayMethod === "bank"
                          ? "border-[#003d34] ring-1 ring-[#003d34]"
                          : "border-[#ded4c4]/80 hover:border-[#003d34]/40"
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                          <PortalIcon name="bank" className="h-5 w-5" />
                        </div>
                        <div>
                          <h5 className="text-xs font-bold text-[#1a1a1a]">Transfer Bank</h5>
                          <p className="text-[11px] text-[#5f6f67]">BCA, Mandiri, BNI, BRI, dll</p>
                        </div>
                      </div>
                      <PortalIcon
                        name="chevronRight"
                        className="h-4 w-4 text-[#5f6f67] transition-colors group-hover:text-[#003d34]"
                      />
                    </button>

                    {/* QRIS */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPayMethod("qris");
                        setShowPayDetail(true);
                      }}
                      className={`group flex w-full cursor-pointer items-center justify-between rounded-2xl border bg-white p-4 text-left shadow-sm transition-all ${
                        selectedPayMethod === "qris"
                          ? "border-[#003d34] ring-1 ring-[#003d34]"
                          : "border-[#ded4c4]/80 hover:border-[#003d34]/40"
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                          <PortalIcon name="qr" className="h-5 w-5" />
                        </div>
                        <div>
                          <h5 className="text-xs font-bold text-[#1a1a1a]">QRIS</h5>
                          <p className="text-[11px] text-[#5f6f67]">Scan kode QR</p>
                        </div>
                      </div>
                      <PortalIcon
                        name="chevronRight"
                        className="h-4 w-4 text-[#5f6f67] transition-colors group-hover:text-[#003d34]"
                      />
                    </button>

                    {/* E-Wallet */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPayMethod("ewallet");
                        setShowPayDetail(true);
                      }}
                      className={`group flex w-full cursor-pointer items-center justify-between rounded-2xl border bg-white p-4 text-left shadow-sm transition-all ${
                        selectedPayMethod === "ewallet"
                          ? "border-[#003d34] ring-1 ring-[#003d34]"
                          : "border-[#ded4c4]/80 hover:border-[#003d34]/40"
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d]">
                          <PortalIcon name="wallet" className="h-5 w-5" />
                        </div>
                        <div>
                          <h5 className="text-xs font-bold text-[#1a1a1a]">E-Wallet</h5>
                          <p className="text-[11px] text-[#5f6f67]">OVO, GoPay, DANA, ShopeePay, dll</p>
                        </div>
                      </div>
                      <PortalIcon
                        name="chevronRight"
                        className="h-4 w-4 text-[#5f6f67] transition-colors group-hover:text-[#003d34]"
                      />
                    </button>
                  </div>

                  {/* Continue Button */}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowPayDetail(true)}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#003d34] py-3.5 text-xs font-bold text-white shadow-md transition-all hover:bg-[#002d27] active:scale-[0.985]"
                    >
                      <span>Lanjutkan Pembayaran</span>
                      <PortalIcon name="chevronRight" className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                /* Step 2: Payment Detail */
                <div className="space-y-4">
                  {selectedPayMethod === "bank" ? (
                    <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/80 space-y-3.5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">Rekening Resmi Kas RT</span>
                          <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 border border-teal-200">
                            BNI
                          </span>
                        </div>
                        <span className="text-[10px] font-medium text-slate-500">
                          Kode Bank: <strong className="font-mono text-slate-800">009</strong>
                        </span>
                      </div>

                      {/* Bank Account Card */}
                      <div className="rounded-2xl bg-gradient-to-br from-[#00382e] via-[#00473e] to-[#0c594b] p-4 text-white shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-emerald-200 uppercase tracking-wider">
                            Bank Negara Indonesia (BNI)
                          </span>
                          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[9.5px] font-bold tracking-wider text-white">
                            KAS RT 010
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] text-emerald-200/80 block uppercase font-mono tracking-wider">
                            Nomor Rekening
                          </span>
                          <span className="font-mono text-2xl font-black tracking-widest text-white drop-shadow-sm select-all">
                            2120289830
                          </span>
                        </div>

                        <div className="border-t border-white/15 pt-2.5">
                          <span className="text-[10px] text-emerald-200/80 block uppercase">
                            Atas Nama
                          </span>
                          <span className="font-bold text-white tracking-wide text-xs">
                            RT 10 RW 21 TEMBESI SAGULUNG BATAM
                          </span>
                        </div>

                        <div className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-2 text-xs">
                          <span className="text-emerald-200 font-medium">Iuran Bulanan RT:</span>
                          <span className="font-bold text-[#f2c94c] text-sm">
                            Rp {duesInfo.monthlyAmount.toLocaleString("id-ID")} <span className="text-[10px] font-normal text-white/80">/ KK / bulan</span>
                          </span>
                        </div>
                      </div>

                      {/* Actions: Copy & View Barcode / Flyer */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleCopyRekening}
                          className="flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#ded4c4] bg-[#f8f5f0] py-2.5 text-xs font-bold text-[#1a1a1a] transition-all hover:bg-[#efeae0] active:scale-95"
                        >
                          <PortalIcon name={copiedBank ? "check" : "copy"} className="h-4 w-4 text-[#003d34]" />
                          <span>{copiedBank ? "Tersalin!" : "Salin No Rek"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setBarcodeTab("rekening");
                            setShowBarcodeModal(true);
                          }}
                          className="flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#003d34]/20 bg-[#e4f0ed] py-2.5 text-xs font-bold text-[#003d34] transition-all hover:bg-[#003d34] hover:text-white active:scale-95"
                        >
                          <PortalIcon name="qr" className="h-4 w-4" />
                          <span>Barcode &amp; Flyer</span>
                        </button>
                      </div>

                      {/* Notice */}
                      <div className="rounded-xl border border-[#d4af37]/40 bg-[#fcf7e8] p-3 text-[11px] leading-relaxed text-[#5c4509]">
                        <div className="mb-1 flex items-center gap-1.5 font-bold text-[#3f2f06]">
                          <PortalIcon name="info" className="h-4 w-4 text-[#8c680a]" />
                          <span>Konfirmasi Pembayaran</span>
                        </div>
                        Setelah transfer, kirim bukti ke Bendahara RT 010 (<strong>Bpk. Niko Diponako</strong>) di <strong>+62 812-6610-3715</strong>.
                      </div>
                    </div>
                  ) : selectedPayMethod === "qris" ? (
                    <div className="rounded-2xl bg-white p-4 shadow-sm border border-[#ded4c4]/80 text-center space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[#efeae0] pb-2.5">
                        <span className="text-xs font-bold text-[#1a1a1a]">QRIS Kas RT 010</span>
                        <span className="rounded-md border border-[#d4af37]/40 bg-[#f2e5bd]/65 px-2 py-0.5 text-[10px] font-bold text-[#5c4509]">
                          Tahap Proses Bank
                        </span>
                      </div>

                      <div className="mx-auto flex h-48 w-48 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#003d34]/25 bg-[#f8f5f0] p-3">
                        <Image
                          src="/assets/pengumuman/qr-rekening-bni-rt10.svg"
                          alt="QR Code Rekening BNI RT 10"
                          width={144}
                          height={144}
                          className="h-36 w-36 object-contain"
                        />
                        <span className="text-[10px] font-bold text-[#003d34] mt-1">QR Info Rekening BNI</span>
                      </div>

                      <div className="rounded-xl bg-[#f8f5f0] p-3 text-[11.5px] text-[#5f6f67] text-left space-y-1.5">
                        <p className="flex items-center gap-1.5 font-semibold text-[#1a1a1a]">
                          <PortalIcon name="info" className="h-4 w-4 shrink-0 text-[#003d34]" />
                          <span>Pendaftaran QRIS Resmi BNI sedang diajukan</span>
                        </p>
                        <p className="text-[11px] leading-relaxed text-[#5f6f67]">
                          Standar QRIS Bank Indonesia (BI EMVCo) membutuhkan Merchant ID resmi dari Bank BNI. Sementara proses berjalan, warga dapat langsung transfer ke <strong>Bank BNI: 2120289830</strong> atau scan QR di atas.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedPayMethod("bank")}
                        className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#ded4c4] bg-[#f8f5f0] py-2.5 text-xs font-bold text-[#003d34] transition-colors hover:bg-[#efeae0]"
                      >
                        <span>Buka Detail Rekening Bank BNI</span>
                        <PortalIcon name="chevronRight" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white p-4 shadow-sm border border-[#ded4c4]/80 space-y-3">
                      <span className="text-xs font-bold text-[#1a1a1a] block">Transfer via E-Wallet</span>
                      <p className="text-xs text-[#5f6f67] leading-relaxed">
                        Jika menggunakan GoPay, OVO, DANA, atau ShopeePay, gunakan menu <strong>Kirim ke Rekening Bank</strong>:
                      </p>
                      <div className="rounded-xl bg-[#f8f5f0] p-3 space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#5f6f67]">Bank Tujuan:</span>
                          <span className="font-bold text-[#1a1a1a]">BNI (009)</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#5f6f67]">No. Rekening:</span>
                          <span className="font-mono font-bold text-[#003d34]">2120289830</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#5f6f67]">Atas Nama:</span>
                          <span className="font-bold text-[#1a1a1a] text-[11px]">RT 10 RW 21 TEMBESI SAGULUNG BATAM</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyRekening}
                        className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#ded4c4] bg-[#f8f5f0] py-2 text-xs font-bold text-[#1a1a1a] hover:bg-[#efeae0]"
                      >
                        <PortalIcon name={copiedBank ? "check" : "copy"} className="h-4 w-4 text-[#003d34]" />
                        <span>{copiedBank ? "No Rek Tersalin!" : "Salin No Rek BNI"}</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleConfirmWA}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#003d34] py-3.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-[#002d27]"
                  >
                    <PortalIcon name="whatsapp" className="h-4 w-4 text-[#f2e5bd]" />
                    <span>Konfirmasi via WhatsApp Bendahara</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── SCREEN 6: KUITANSI PEMBAYARAN ──────────────────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "kuitansi" && receiptData && (
          <div className="flex-1 animate-in fade-in duration-150">
            {/* Top Bar with Back Button */}
            <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white shadow-sm sm:rounded-t-[2rem]">
              <button
                type="button"
                onClick={navigateBack}
                className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-[#f2e5bd]"
              >
                <PortalIcon name="arrowLeft" className="h-5 w-5" />
                <span>Kuitansi Pembayaran</span>
              </button>
              <div className="w-6" />
            </header>

            <div className="p-4">
              <div className="relative rounded-2xl bg-white p-5 shadow-sm border border-slate-200/90 pb-7">
                {/* Kop & Logo */}
                <div className="flex items-start justify-between border-b border-slate-100 pb-3.5">
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200">
                      <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3z" />
                      </svg>
                    </div>
                    <div>
                      <span className="block text-[11px] font-black uppercase tracking-wider text-emerald-950 leading-none">
                        CIPTA
                      </span>
                      <span className="block text-[11px] font-black uppercase tracking-wider text-emerald-800 leading-none">
                        GREEN VILLE
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] font-black uppercase tracking-wide text-slate-800 leading-tight">
                      RT 010 / RW 021
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500 leading-tight">
                      Cipta Green Ville
                    </p>
                  </div>
                </div>

                {/* Title */}
                <div className="my-4 text-center">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    KUITANSI PEMBAYARAN IURAN
                  </h3>
                </div>

                {/* Table Details */}
                <div className="space-y-1.5 text-xs text-slate-700 py-1">
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">Nama</span>
                    <span className="col-span-8 font-bold text-slate-900">: {receiptData.name}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">Blok / No</span>
                    <span className="col-span-8 font-bold text-slate-900">: {receiptData.cluster} {receiptData.blockOrUnit}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">ID Warga</span>
                    <span className="col-span-8 font-mono font-bold text-slate-900">: {receiptData.residentId}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">Bulan</span>
                    <span className="col-span-8 font-bold text-emerald-800">: {receiptData.monthPeriod}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">Tanggal Bayar</span>
                    <span className="col-span-8 text-slate-800 font-semibold">: {receiptData.paymentDate}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">Jumlah</span>
                    <span className="col-span-8 font-black text-slate-900">: {formatRupiah(receiptData.amount)}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">Metode</span>
                    <span className="col-span-8 text-slate-800 font-semibold">: {receiptData.paymentMethod}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 text-slate-500 font-medium">No. Ref</span>
                    <span className="col-span-8 font-mono text-slate-800 font-semibold">: {receiptData.referenceNo}</span>
                  </div>
                </div>

                {/* Note & Illustration */}
                <div className="mt-4 border-t border-slate-100 pt-3 text-center">
                  <p className="text-[10px] leading-relaxed text-slate-500">
                    Terima kasih atas pembayaran iuran <br />
                    RT 010 / RW 021 Cipta Green Ville.
                  </p>

                  <div className="my-2.5 flex items-center justify-center opacity-70 text-emerald-700">
                    <svg className="h-6 w-32" viewBox="0 0 160 30" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M5 25h150M15 25V15l10-8 10 8v10M45 25V12l12-9 12 9v13M80 25V16l8-6 8 6v9M105 25V10l15-7 15 7v15M20 25v-5h6v5M52 25v-7h8v7M115 25v-8h10v8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>

                  <p className="text-[9.5px] font-medium italic text-emerald-800 font-serif">
                    &ldquo;Bersama Membangun Lingkungan yang Lebih Baik&rdquo;
                  </p>
                </div>

                {/* Sawtooth / Jagged Bottom Paper Edge */}
                <div className="absolute -bottom-2 left-0 right-0 h-2.5 overflow-hidden">
                  <svg className="w-full text-[#f8faf9]" viewBox="0 0 400 10" preserveAspectRatio="none" fill="currentColor">
                    <path d="M0,0 L10,10 L20,0 L30,10 L40,0 L50,10 L60,0 L70,10 L80,0 L90,10 L100,0 L110,10 L120,0 L130,10 L140,0 L150,10 L160,0 L170,10 L180,0 L190,10 L200,0 L210,10 L220,0 L230,10 L240,0 L250,10 L260,0 L270,10 L280,0 L290,10 L300,0 L310,10 L320,0 L330,10 L340,0 L350,10 L360,0 L370,10 L380,0 L390,10 L400,0 L400,10 L0,10 Z" />
                  </svg>
                </div>
              </div>

              {/* Action Buttons: Unduh PDF & Bagikan */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  disabled={downloadingPdf}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <svg className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>{downloadingPdf ? "Menyiapkan..." : "Unduh PDF"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareReceipt}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <svg className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                  </svg>
                  <span>{copiedReceipt ? "Tersalin!" : "Bagikan"}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── SCREEN 7: MENU LAINNYA ─────────────────────────────────────────────── */}
        {/* ========================================================================= */}
        {activeScreen === "lainnya" && (
          <div className="flex-1 bg-[#f8f5f0] animate-in fade-in duration-150 sm:rounded-t-[2rem]">
            {/* Top Bar with Back Button */}
            <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white shadow-sm sm:rounded-t-[2rem]">
              <button
                type="button"
                onClick={navigateBack}
                className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-[#f2e5bd]"
              >
                <PortalIcon name="arrowLeft" className="h-5 w-5" />
                <span>Menu Warga &amp; Layanan</span>
              </button>
              <div className="w-6" />
            </header>

            <div className="space-y-5 p-4">
              {/* Resident Info Box */}
              <div className="relative overflow-hidden rounded-2xl border border-[#d4af37]/35 bg-gradient-to-br from-[#002d27] via-[#003d34] to-[#085247] p-4 text-white shadow-md">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#d4af37]/15 blur-xl"
                />
                <div className="relative flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f2e5bd] to-[#d4af37] text-lg font-bold text-[#1a1a1a] shadow-sm">
                    {displayName.charAt(0).toUpperCase() || "W"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2e5bd]">
                      Akun Warga Terdaftar
                    </span>
                    <h3 className="mt-0.5 truncate text-base font-bold text-white">
                      {displayName}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-white/85">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <PortalIcon name="mapPin" className="h-3.5 w-3.5 text-[#f2e5bd]" />
                        <span>{fullAddress}</span>
                      </span>
                      <span className="rounded-md bg-white/12 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#f2e5bd]">
                        {residentId}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Menu Sections */}
              <div className="space-y-2.5">
                <span className="block px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5f6f67]">
                  Fitur &amp; Layanan Utama
                </span>

                <div className="divide-y divide-[#efeae0] overflow-hidden rounded-2xl border border-[#ded4c4]/80 bg-white shadow-[0_6px_20px_rgba(0,61,52,0.05)]">
                  <Link
                    href="/portal/profil-rumah/"
                    className="group flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-[#f8f5f0]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                        <PortalIcon name="home" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a] group-hover:text-[#003d34]">
                          Profil Rumah &amp; Anggota
                        </span>
                        <span className="block truncate text-[11px] text-[#5f6f67]">
                          Data KK, kendaraan, dan kontak
                        </span>
                      </div>
                    </div>
                    <PortalIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#5f6f67] group-hover:text-[#003d34]" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => setIsEditAddressOpen(true)}
                    className="group flex w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-[#f8f5f0]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                        <PortalIcon name="mapPin" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a] group-hover:text-[#003d34]">
                          Ubah Alamat Unit Rumah
                        </span>
                        <span className="block text-[11px] leading-4 text-[#5f6f67]">
                          Sesuaikan cluster &amp; nomor unit Anda
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#003d34]/15 bg-[#e4f0ed] px-3 py-1.5 text-[11px] font-bold text-[#003d34] transition-colors group-hover:bg-[#003d34] group-hover:text-white">
                      <PortalIcon name="edit" className="h-3.5 w-3.5" />
                      <span>Ubah</span>
                    </span>
                  </button>

                  <Link
                    href="/layanan/"
                    className="group flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-[#f8f5f0]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d]">
                        <PortalIcon name="fileText" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a] group-hover:text-[#003d34]">
                          Layanan &amp; Pengajuan Surat
                        </span>
                        <span className="block truncate text-[11px] text-[#5f6f67]">
                          Surat pengantar RT, izin renovasi, lapor warga
                        </span>
                      </div>
                    </div>
                    <PortalIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#5f6f67] group-hover:text-[#003d34]" />
                  </Link>

                  <Link
                    href="/kabar-warga/"
                    className="group flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-[#f8f5f0]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                        <PortalIcon name="newspaper" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a] group-hover:text-[#003d34]">
                          Kabar Warga &amp; Pengumuman
                        </span>
                        <span className="block truncate text-[11px] text-[#5f6f67]">
                          Informasi lingkungan &amp; kegiatan RT 010
                        </span>
                      </div>
                    </div>
                    <PortalIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#5f6f67] group-hover:text-[#003d34]" />
                  </Link>

                  <Link
                    href="/kerohanian/"
                    className="group flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-[#f8f5f0]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f2e5bd]/70 text-[#7a5c0d]">
                        <PortalIcon name="bookOpen" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a] group-hover:text-[#003d34]">
                          Artikel Kerohanian Warga
                        </span>
                        <span className="block truncate text-[11px] text-[#5f6f67]">
                          Renungan iman &amp; kerukunan lingkungan
                        </span>
                      </div>
                    </div>
                    <PortalIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#5f6f67] group-hover:text-[#003d34]" />
                  </Link>

                  <Link
                    href="/palugada/"
                    className="group flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-[#f8f5f0]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f0ed] text-[#003d34]">
                        <PortalIcon name="store" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a] group-hover:text-[#003d34]">
                          Lapak PALUGADA Warga
                        </span>
                        <span className="block truncate text-[11px] text-[#5f6f67]">
                          Pasar produk &amp; jasa warga Cipta Greenville
                        </span>
                      </div>
                    </div>
                    <PortalIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#5f6f67] group-hover:text-[#003d34]" />
                  </Link>
                </div>
              </div>

              {/* Admin Section if Admin */}
              {user?.isAdmin && (
                <div className="space-y-2">
                  <span className="block px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#7a5c0d]">
                    Akses Pengurus RT
                  </span>
                  <Link
                    href="/admin/"
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/45 bg-gradient-to-r from-[#fcf7e8] to-[#f5e9c6]/70 p-3.5 text-[#1a1a1a] shadow-sm transition-colors hover:border-[#d4af37]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#003d34] text-[#f2e5bd]">
                        <PortalIcon name="shield" className="h-5 w-5" active />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1a1a1a]">
                          Buka Dashboard Pengurus RT
                        </span>
                        <span className="block truncate text-[11px] text-[#5c4509]">
                          Verifikasi iuran, approval surat, kelola warga
                        </span>
                      </div>
                    </div>
                    <PortalIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#7a5c0d] transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              )}

              {/* Logout */}
              <div className="pt-1">
                <Link
                  href="/keluar/"
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/90 py-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100"
                >
                  <PortalIcon name="logout" className="h-4 w-4" />
                  <span>Keluar Akun Warga</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ── FLOATING ISLAND BOTTOM NAVIGATION DOCK ──────────────────────────────── */}
        {/* ========================================================================= */}
        <nav
          aria-label="Navigasi Bawah Portal Warga"
          className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[calc(100%-1.5rem)] max-w-[416px] rounded-2xl border border-[#ded4c4]/90 bg-white/94 px-2 py-1.5 shadow-[0_14px_40px_rgba(0,61,52,0.16)] backdrop-blur-xl"
        >
          <div className="grid grid-cols-4 gap-1 text-center">
            {(
              [
                ["beranda", "Beranda", "home"],
                ["riwayat", "Riwayat", "history"],
                ["pembayaran", "Bayar", "wallet"],
                ["lainnya", "Lainnya", "grid"],
              ] as const
            ).map(([tabId, label, iconName]) => {
              const active = activeScreen === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => switchTab(tabId)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003d34] ${
                    active
                      ? "bg-[#003d34] text-[#f2e5bd] shadow-sm"
                      : "text-[#5f6f67] hover:bg-[#e4f0ed]/60 hover:text-[#003d34]"
                  }`}
                >
                  <PortalIcon name={iconName} className="h-5 w-5" active={active} />
                  <span
                    className={`text-[10.5px] leading-tight ${
                      active ? "font-bold text-white" : "font-semibold"
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Modal Edit Alamat Rumah Mandiri */}
        <EditAddressModal
          isOpen={isEditAddressOpen}
          onClose={() => setIsEditAddressOpen(false)}
          currentCluster={userCluster}
          currentBlock={userBlock}
          onSaved={() => {
            // Address change request is recorded as pending_review.
            // Verified address remains active until approved by RT administrators.
            refreshDataRef.current?.(true);
          }}
        />

        {/* Modal Barcode QR & Flyer Rekening Kas RT 010 */}
        {showBarcodeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl transition-all">
              {/* Header */}
              <div className="flex items-center justify-between bg-gradient-to-r from-[#002b24] via-[#003d34] to-[#004d42] px-4 py-3.5 text-white">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-[#f2e5bd]">
                    <PortalIcon name="qr" className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold leading-tight">Barcode &amp; Rekening Kas RT</h3>
                    <p className="text-[10px] text-[#f2e5bd]/90">RT 010 / RW 021 Cipta Green Ville</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBarcodeModal(false)}
                  aria-label="Tutup modal barcode"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  <PortalIcon name="close" className="h-4 w-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-3 border-b border-slate-100 bg-slate-50 p-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setBarcodeTab("rekening")}
                  className={`rounded-xl py-2 transition-all ${
                    barcodeTab === "rekening"
                      ? "bg-white text-emerald-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  QR Rekening
                </button>
                <button
                  type="button"
                  onClick={() => setBarcodeTab("wa")}
                  className={`rounded-xl py-2 transition-all ${
                    barcodeTab === "wa"
                      ? "bg-white text-emerald-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  QR WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setBarcodeTab("flyer")}
                  className={`rounded-xl py-2 transition-all ${
                    barcodeTab === "flyer"
                      ? "bg-white text-emerald-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Flyer Resmi
                </button>
              </div>

              {/* Content */}
              <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto">
                {barcodeTab === "rekening" && (
                  <div className="space-y-3 text-center">
                    <div className="mx-auto flex h-48 w-48 items-center justify-center rounded-2xl bg-white border-2 border-emerald-100 p-3 shadow-inner">
                      <Image
                        src="/assets/pengumuman/qr-rekening-bni-rt10.svg"
                        alt="QR Code Rekening BNI RT 10"
                        width={160}
                        height={160}
                        className="h-40 w-40 object-contain"
                      />
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 text-left space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Bank:</span>
                        <span className="font-bold text-slate-900">BNI (Kode 009)</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">No. Rekening:</span>
                        <span className="font-mono font-black text-emerald-800 text-sm select-all">2120289830</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Atas Nama:</span>
                        <span className="font-bold text-slate-900 text-[10.5px]">RT 10 RW 21 TEMBESI SAGULUNG BATAM</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Scan QR di atas via Google Lens / Kamera HP untuk langsung menyalin rincian transfer.
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyRekening}
                      className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#003d34] py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#002d27] active:scale-95"
                    >
                      <PortalIcon name={copiedBank ? "check" : "copy"} className="h-4 w-4 text-[#f2e5bd]" />
                      <span>{copiedBank ? "Nomor Rekening Tersalin!" : "Salin Nomor Rekening BNI"}</span>
                    </button>
                  </div>
                )}

                {barcodeTab === "wa" && (
                  <div className="space-y-3 text-center">
                    <div className="mx-auto flex h-48 w-48 items-center justify-center rounded-2xl bg-white border-2 border-emerald-100 p-3 shadow-inner">
                      <Image
                        src="/assets/pengumuman/qr-wa-konfirmasi-rt10.svg"
                        alt="QR WhatsApp Konfirmasi Bendahara"
                        width={160}
                        height={160}
                        className="h-40 w-40 object-contain"
                      />
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 p-3 text-left space-y-1 border border-emerald-100">
                      <div className="flex justify-between text-xs">
                        <span className="text-emerald-800 font-medium">Kontak Bendahara:</span>
                        <span className="font-bold text-emerald-950">Niko Diponako</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-emerald-800 font-medium">WhatsApp:</span>
                        <span className="font-mono font-bold text-emerald-950">+62 812-6610-3715</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Scan QR ini dengan kamera HP untuk langsung membuka obrolan WhatsApp dengan Pak Niko untuk verifikasi pembayaran.
                    </p>
                    <button
                      type="button"
                      onClick={handleConfirmWA}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#20ba5a] active:scale-95 transition-all"
                    >
                      <span>Buka Chat WhatsApp Bendahara</span>
                    </button>
                  </div>
                )}

                {barcodeTab === "flyer" && (
                  <div className="space-y-3 text-center">
                    <div className="relative mx-auto overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
                      <Image
                        src="/assets/pengumuman/iuran-bni-rt10.jpg"
                        alt="Pengumuman Resmi Iuran RT 10 Cipta Green Ville"
                        width={400}
                        height={600}
                        className="w-full object-contain max-h-72"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Informasi Resmi Iuran Bulanan RT 010 / RW 021 Perumahan Cipta Green Ville (Rp 10.000 / KK / bulan).
                    </p>
                    <a
                      href="/assets/pengumuman/iuran-bni-rt10.jpg"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-200 text-center transition-colors"
                    >
                      Buka Flyer Ukuran Penuh ↗
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
