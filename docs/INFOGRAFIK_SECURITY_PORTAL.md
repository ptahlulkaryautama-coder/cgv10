# 🛡️ INFOGRAFIK & PANDUAN OPERASIONAL: SECURITY PORTAL CGV10

> **Sistem Manajemen Gerbang & Buku Tamu Digital Pos Keamanan Perumahan Grand Victoria (CGV10)**  
> *Versi 1.0 — Cepat, Akurat, Aman, & Ramah Smartphone/Tablet Pos Satpam*

---

## 🧭 PETA ALUR KERJA POS SECURITY (30 DETIK FLOW)

```mermaid
flowchart TD
    A([🚗 Tamu / Kurir Tiba di Pos]) --> B{Pilih Preset Cepat / Isi Form}
    
    B -->|Kurir Ekspedisi / Ojol| C[⚡ Klik Preset: Shopee/Gojek/Grab/J&T]
    B -->|Tamu Warga / Teknisi| D[📝 Input: Nama, Cluster & No. Unit]
    
    C --> E[📸 Ambil Foto Wajah / Kendaraan]
    D --> E
    
    E --> F{Perlu Titip KTP?}
    F -->|Ya: Teknisi / Vendor / Tamu Menginap| G[🪪 Jepret KTP & Centang 'KTP Disimpan di Pos']
    F -->|Tidak: Kurir Kilat / Drop Off| H[⏩ Lewati KTP]
    
    G --> I[✅ Klik 'Simpan Log Pengunjung']
    H --> I
    
    I --> J[🟢 Status: 'Sedang di Dalam' (Live Monitoring)]
    
    J --> K([🚗 Tamu Menuju Gerbang Keluar])
    K --> L[🔴 Klik 1-Tap 'Check-out' di Dashboard]
    L --> M([🏁 Selesai & Durasi Kunjungan Terekam])
```

---

## 📱 1. AKSES TERMINAL & PERANGKAT POS

| Komponen | Detail Petunjuk |
| :--- | :--- |
| **URL Akses** | `https://portalwargacgv.id/security` atau `/security` |
| **Perangkat Disarankan** | Tablet Android / iPad Pos Satpam, Smartphone Operasional Satpam |
| **Instalasi PWA** | Buka di Chrome/Safari ➡️ Klik *Tambahkan ke Layar Utama* (Homescreen Icon) |
| **Role Berwenang** | `security_guard`, `super_admin`, `ketua_rt`, `sekretaris` |
| **Mode Layar** | Dilengkapi Jam Digital Real-time WIB & High-Contrast Mode Siang/Malam |

---

## ⚡ 2. FITUR UTAMA & CARA PENGGUNAAN

### A. 🎯 1-Tap Quick Presets (Untuk Kurir & Ojol)
Saat jam sibuk pengantaran paket (Shopee, Gojek, Grab, SiCepat), gunakan tombol cepat di atas formulir:
1. Ketuk preset yang sesuai (misal: **Shopee Express** / **Gojek**).
2. Sistem otomatis mengisi **Kategori**, **Instansi**, dan **Tujuan Pengantaran**.
3. Petugas cukup memasukkan **Cluster** dan **Nomor Unit** tujuan warga.
4. Waktu proses check-in pangkas hingga **di bawah 15 detik!**

### B. 📝 Formulir Pendaftaran Tamu Lengkap
Untuk tamu pribadi, rombongan, teknisi provider, atau tukang renovasi:
* **Nama Pengunjung**: Masukkan nama jelas atau nama pengemudi.
* **Tipe Tujuan**: 
  - 🏠 *Rumah Warga* (Pilih Cluster: Aurora, dll & Nomor Unit).
  - 🏢 *Fasilitas Umum* (Masjid Al-Ikhlas, Balai Warga, Taman, Kolam Renang).
* **Nomor Plat Kendaraan**: Catat plat motor/mobil (misal: `B 1234 CGV`).
* **Catatan Khusus**: Tambahkan catatan bila membawa material, tangga, atau menginap.

---

## 📷 3. PROTOKOL KAMERA & PRIVASI DATA (KTP VAULT)

```
┌────────────────────────────────────────────────────────┐
│              STANDAR PENGAMBILAN FOTO                   │
├──────────────────────────┬─────────────────────────────┤
│   📸 FOTO WAJAH/KENDARAAN │   🪪 FOTO DOKUMEN IDENTITAS │
│                          │                             │
│ • Pastikan wajah terlihat│ • Hanya untuk tamu khusus   │
│   jelas tanpa masker.    │   (teknisi, vendor, tukang).│
│ • Boleh foto plat nomor  │ • Masuk ke 'Encrypted Vault'│
│   atau logo jaket kurir. │ • Tertutup otomatis di layar│
│ • Otomatis dikompresi    │ • Hanya dibuka saat audit/  │
│   agar hemat kuota/cepat.│   verifikasi darurat.       │
└──────────────────────────┴─────────────────────────────┘
```

> 🔒 **Perlindungan Privasi KTP**:  
> Foto KTP yang diunggah disimpan di *Private Storage Bucket*. Pada dashboard, dokumen tersembunyi secara default dan hanya dapat dilihat dengan menekan tombol **"Buka Akses KTP"** (dilengkapi signed URL berdurasi 5 menit & audit log).

---

## 🚦 4. DASHBOARD MONITORING & CHECK-OUT

### Tab Filter Cepat
* 🟢 **Sedang di Dalam (Aktif)**: Menampilkan seluruh tamu yang masih berada di kawasan klaster. Disertai penghitung waktu *real-time elapsed* (misal: *Berada di dalam: 35 menit*).
* 📅 **Masuk Hari Ini**: Rekapitulasi seluruh pengunjung yang datang sejak pukul 00:00 WIB hari ini.
* ⚪ **Sudah Keluar**: Riwayat tamu yang telah checkout dengan aman.
* 🔎 **Kolom Pencarian Pintar**: Cari instan berdasarkan Nama, Plat Nomor, Instansi, atau Nomor Unit.

### 🔴 Prosedur Check-Out Tamu (Saat Keluar Gerbang)
1. Saat kendaraan tamu tiba di portal keluar, cari nama atau plat nomornya di tab **Sedang di Dalam**.
2. Tekan tombol merah **`Check-out`**.
3. Sistem memberikan getaran konfirmasi *(Haptic Feedback)* dan langsung memindahkan status tamu ke riwayat keluar.
4. Kembalikan fisik KTP jika sebelumnya ada penitipan kartu identitas di pos.

---

## 🚨 5. PROTOKOL KEADAAN DARURAT & ESKALASI

| Situasi | Tindakan Petugas Security |
| :--- | :--- |
| **Kunjungan Melebihi Batas (> 4 Jam)** | Periksa detail log, hubungi nomor rumah/warga yang dituju untuk konfirmasi keberadaan tamu/teknisi. |
| **Tamu Tanpa Identitas / Menolak Difoto** | Tahan di pos gerbang utama, lakukan verifikasi langsung via telepon / interkom ke pemilik rumah. |
| **Kurir Salah Alamat / Rumah Kosong** | Petugas dapat menolak izin masuk atau mengarahkan kurir menitipkan paket di Pos Utama (catat di form). |
| **Kecurigaan / Insiden Keamanan** | Tekan detail log, catat waktu & foto wajah/plat, segera laporkan ke **Ketua RT** dan grup koordinasi pengurus. |

---

## 💡 TIPS KELANCARAN PETUGAS POS SATPAM

1. ⚡ **Gunakan Shortcut Preset**: Menghemat waktu antrean kendaraan di jam paket sore hari.
2. 🔄 **Sinkronisasi Berkala**: Tekan ikon *Refresh* di pojok kanan atas untuk memuat data terbaru jika ada pergantian shift pos.
3. 🔋 **Koneksi Stabil**: Jika koneksi seluler lambat, aplikasi memiliki auto-compress foto sehingga pengiriman tetap instan.
4. 📋 **Serah Terima Shift**: Sebelum pergantian shift jaga, pastikan tab *Sedang di Dalam* diperiksa bersama petugas shift berikutnya.
