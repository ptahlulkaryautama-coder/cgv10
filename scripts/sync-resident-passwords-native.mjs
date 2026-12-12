/**
 * DEPRECATED — Script Pendaftaran Native Warga Portal CGV10
 *
 * PERINGATAN KEAMANAN (SEC-02 Remediasi):
 * Mekanisme pendaftaran native massal menggunakan password default bersama
 * ('cgv10warga') telah DITIADAKAN.
 *
 * Menggunakan signUp massal dengan password yang sama membahayakan seluruh akun warga.
 * Alur yang benar adalah:
 * 1. Pendaftaran mandiri oleh warga via /masuk/ (warga menetapkan password sendiri)
 * 2. ATAU Pengiriman tautan undangan/aktivasi via Supabase Auth generateLink
 *
 * Script ini dinonaktifkan dari eksekusi otomatis demi perlindungan data akun warga.
 */

import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Baca .env.local
const envPath = path.resolve(process.cwd(), ".env.local");
if (!fs.existsSync(envPath)) {
  console.error("❌ File .env.local tidak ditemukan.");
  process.exit(1);
}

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

const supabaseUrl = envVars["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRoleKey = envVars["SUPABASE_SERVICE_ROLE_KEY"];

if (!supabaseUrl || !serviceRoleKey) {
  console.error("❌ Konfigurasi Supabase belum lengkap di .env.local.");
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  console.log("================================================================");
  console.log("⚠️  SCRIPT INI TELAH DINONAKTIFKAN KARENA KEBIJAKAN KEAMANAN (SEC-02)");
  console.log("================================================================");
  console.log("Mekanisme pendaftaran massal dengan password default bersama telah ditiadakan.");
  console.log("Untuk mengelola akun warga secara aman:");
  console.log("  - Gunakan registrasi mandiri: warga mendaftar dan menentukan password via /masuk/");
  console.log("  - Untuk mengirim ulang link reset: gunakan scripts/sync-resident-passwords.mjs");
  console.log("================================================================");

  // Verifikasi jumlah pendaftaran tanpa melakukan mutasi kredensial
  const { count, error } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("id", { count: "exact", head: true });

  if (error) {
    console.error("Gagal memeriksa antrean:", error.message);
  } else {
    console.log(`Informasi: ${count ?? 0} permohonan pendaftaran tercatat di sistem.`);
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
