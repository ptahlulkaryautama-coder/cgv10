"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type GateState = "checking" | "authorized" | "denied" | "local_demo";

const allowedSecurityRoles = [
  "security",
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
];

export function SecurityAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const supabaseState = useMemo(() => {
    try {
      return { client: getSupabaseBrowserClient(), error: "" };
    } catch {
      return { client: null, error: "Layanan Supabase belum terkonfigurasi." };
    }
  }, []);

  const [state, setState] = useState<GateState>("checking");
  const [message, setMessage] = useState("Memeriksa otorisasi petugas pos security...");

  const handleReLogin = useCallback(async () => {
    if (supabaseState.client) {
      try {
        await supabaseState.client.auth.signOut({ scope: "local" });
      } catch {}
    }
    router.replace("/admin/login/?next=/security/");
  }, [router, supabaseState.client]);

  useEffect(() => {
    let mounted = true;

    async function checkAuth() {
      // SECURITY (SEC-04): Fail closed if client is missing
      if (!supabaseState.client) {
        if (mounted) {
          setState("denied");
          setMessage("Layanan autentikasi Supabase tidak terhubung. Hubungi pengurus sistem.");
        }
        return;
      }

      const client = supabaseState.client;

      try {
        const { data: sessionData, error: sessionErr } = await client.auth.getSession();
        if (!mounted) return;

        // SECURITY (SEC-04): Fail closed on session verification errors
        if (sessionErr) {
          setState("denied");
          setMessage("Sesi otentikasi tidak valid atau gagal diverifikasi. Harap login kembali.");
          return;
        }

        // SECURITY (SEC-04): If no session exists, redirect to login
        if (!sessionData?.session?.user) {
          // Explicit local development bypass ONLY if explicitly configured in non-production
          const isExplicitLocalDev =
            process.env.NODE_ENV === "development" &&
            process.env.NEXT_PUBLIC_ALLOW_LOCAL_SECURITY_BYPASS === "true";

          if (isExplicitLocalDev) {
            setState("local_demo");
            return;
          }

          setState("denied");
          setMessage("Sesi tidak ditemukan. Mengarahkan ke halaman login petugas pos keamanan...");
          router.replace("/admin/login/?next=/security/");
          return;
        }

        const user = sessionData.session.user;

        // Check user roles
        const { data: roles, error: roleErr } = await client
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id);

        if (!mounted) return;

        if (roleErr) {
          setState("denied");
          setMessage("Gagal membaca hak akses akun petugas. Akses pos keamanan ditolak.");
          return;
        }

        const userRoles = (roles ?? []).map((r) => r.role);
        const hasAccess = userRoles.some((r) => allowedSecurityRoles.includes(r));

        if (!hasAccess) {
          setState("denied");
          setMessage(
            "Akses Ditolak: Buku Tamu Pos Keamanan hanya dapat diakses oleh petugas pos keamanan dan pengurus RT yang berwenang. Akun warga biasa tidak diizinkan membuka data buku tamu dan pengunjung.",
          );
          return;
        }

        setState("authorized");
      } catch (err: unknown) {
        if (!mounted) return;
        const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memeriksa akses.";
        setState("denied");
        setMessage(msg);
      }
    }

    void checkAuth();

    // Listen to auth state transitions to immediately revoke on sign out
    const client = supabaseState.client;
    let authSubscription: { unsubscribe: () => void } | null = null;
    if (client) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (!mounted) return;
        if (event === "SIGNED_OUT" || !session) {
          setState("denied");
          setMessage("Sesi telah berakhir. Mengarahkan ke halaman login...");
          router.replace("/admin/login/?next=/security/");
        } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
          void checkAuth();
        }
      });
      authSubscription = data.subscription;
    }

    return () => {
      mounted = false;
      authSubscription?.unsubscribe();
    };
  }, [router, supabaseState.client]);

  if (state === "checking") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f8f5f0] px-4 text-foreground font-sans">
        <section className="w-full max-w-md rounded-3xl border border-[#ded4c4] bg-[#fdfcf9] p-8 text-center shadow-xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-accent shadow-md">
            <span className="text-2xl">🛡️</span>
          </div>
          <h1 className="mt-5 text-xl font-black text-primary font-mono">Buku Tamu Security</h1>
          <p className="mt-2 text-sm font-semibold text-muted leading-relaxed">{message}</p>
          <div className="mx-auto mt-6 h-1.5 w-32 overflow-hidden rounded-full bg-primary-soft">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
          </div>
        </section>
      </main>
    );
  }

  if (state === "denied") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f8f5f0] px-4 text-foreground font-sans">
        <section className="w-full max-w-md rounded-3xl border border-rose-200 bg-[#fdfcf9] p-8 text-center shadow-xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 shadow-sm">
            <span className="text-2xl">🚫</span>
          </div>
          <h1 className="mt-5 text-xl font-black text-foreground font-mono">Akses Terbatas Pos Security</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted" aria-live="polite">
            {message}
          </p>
          <div className="mt-8 flex flex-col gap-3 font-mono">
            <button
              type="button"
              onClick={handleReLogin}
              className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-accent shadow-md transition-colors hover:bg-primary-hover"
            >
              Masuk dengan Akun Petugas / Pengurus
            </button>
            <Link
              href="/portal/"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#ded4c4] bg-[#f1eadf] px-5 text-sm font-bold text-primary transition-colors hover:bg-[#e6dccf]"
            >
              Kembali ke Portal Warga
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (state === "local_demo") {
    return (
      <>
        <aside
          role="alert"
          aria-label="Mode Testing Lokal"
          className="sticky top-0 z-[100] border-b border-amber-600 bg-amber-400 px-4 py-2.5 text-center text-xs font-black text-slate-950 shadow-md"
        >
          <div className="flex items-center justify-center gap-2">
            <span className="text-base">⚠️</span>
            <span>
              MODE TESTING LOKAL: Bypass autentikasi aktif HANYA di development environment (NEXT_PUBLIC_ALLOW_LOCAL_SECURITY_BYPASS=true). Tidak dapat aktif di production.
            </span>
          </div>
        </aside>
        {children}
      </>
    );
  }

  return <>{children}</>;
}
