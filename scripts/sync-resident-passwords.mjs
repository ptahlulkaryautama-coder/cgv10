/**
 * Script Pengelolaan Akun & Undangan Warga Portal CGV10
 *
 * PERINGATAN KEAMANAN (SEC-02 Remediasi):
 * Mekanisme penetapan password default bersama (misalnya 'cgv10warga') telah DITIADAKAN.
 * Menetapkan password massal identik membuka risiko pengambilalihan akun warga.
 *
 * Script ini sekarang menggunakan mekanisme resmi Supabase Auth:
 * - Pembuatan recovery link / invite link individual (generateLink)
 * - Pembuatan akun baru dengan random cryptographically secure temporary token (jika diperlukan)
 * - Secara default berjalan dalam mode SIMULASI (--dry-run)
 * - Membutuhkan flag eksplisit --execute untuk melakukan modifikasi
 *
 * JANGAN JALANKAN TERHADAP DATABASE PRODUCTION TANPA PROSEDUR RESMI PENGURUS.
 */

import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const isExecute = process.argv.includes("--execute");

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
  console.error("❌ SUPABASE_SERVICE_ROLE_KEY belum diisi di .env.local!");
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

function generateSecureRandomPassword() {
  return crypto.randomBytes(24).toString("base64url");
}

async function main() {
  console.log("========================================================");
  console.log("🛡️  PORTAL WARGA CGV10 — SECURE RESIDENT ACCOUNT PROVISIONER");
  console.log("========================================================");
  console.log(`Mode: ${isExecute ? "⚡ EKSEKUSI AKTIF (--execute)" : "🔍 SIMULASI (DRY-RUN - gunakan --execute untuk menjalankan)"}\n`);

  // 1. Ambil semua pendaftaran warga
  const { data: requests, error: reqErr } = await supabaseAdmin
    .from("resident_registration_requests")
    .select("id, email, display_name, status, cluster, block_or_unit");

  if (reqErr) {
    console.error("❌ Gagal mengambil data pendaftaran warga:", reqErr.message);
    process.exit(1);
  }

  console.log(`📋 Ditemukan ${requests.length} data pendaftaran warga.`);

  // 2. Ambil semua auth users
  const { data: authUsersData, error: usersErr } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (usersErr) {
    console.error("❌ Gagal mengambil daftar auth users:", usersErr.message);
    process.exit(1);
  }

  const authUserMap = new Map();
  for (const u of authUsersData.users) {
    if (u.email) {
      authUserMap.set(u.email.toLowerCase().trim(), u);
    }
  }

  console.log(`🔐 Total ${authUsersData.users.length} akun terdaftar di Supabase Auth.\n`);

  let alreadyExistsCount = 0;
  let newInvitesCount = 0;
  let failedCount = 0;

  const processedEmails = new Set();

  for (const req of requests) {
    const email = req.email?.toLowerCase().trim();
    if (!email || processedEmails.has(email)) continue;
    processedEmails.add(email);

    const existingAuthUser = authUserMap.get(email);

    try {
      if (existingAuthUser) {
        alreadyExistsCount++;
        // Akun sudah ada di Auth. JANGAN pernah menimpa password dengan password default bersama!
        if (isExecute) {
          // Opsi aman: buatkan individual recovery link untuk warga yang membutuhkan reset
          const { error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
            type: "recovery",
            email,
          });

          if (linkErr) {
            failedCount++;
          }
        }
      } else {
        newInvitesCount++;
        // Akun belum ada di Auth.
        if (isExecute) {
          // Buat akun baru dengan random secure token dan status unconfirmed/invite
          const randomPass = generateSecureRandomPassword();
          const { error: createErr } = await supabaseAdmin.auth.admin.createUser({
            email,
            password: randomPass,
            email_confirm: false,
            user_metadata: {
              display_name: req.display_name || "Warga CGV10",
              cluster: req.cluster,
              block_or_unit: req.block_or_unit,
            },
          });

          if (createErr) {
            failedCount++;
          }
        }
      }
    } catch {
      failedCount++;
    }
  }

  console.log("==========================================");
  console.log("📊 RINGKASAN AUDIT AKUN WARGA:");
  console.log(`- Akun Terdaftar di Auth : ${alreadyExistsCount}`);
  console.log(`- Akun Baru Perlu Invite : ${newInvitesCount}`);
  if (failedCount > 0) {
    console.log(`- Gagal Diproses         : ${failedCount}`);
  }
  console.log("------------------------------------------");
  console.log("🔒 KEBIJAKAN KEAMANAN TERPASANG:");
  console.log("- Penetapan password default bersama (cgv10warga) SUDAH DITIADAKAN.");
  console.log("- Setiap akun harus menggunakan reset mandiri atau undangan individual.");
  console.log("==========================================");
}

main().catch((err) => {
  console.error("Fatal error:", err.message);
  process.exit(1);
});
