-- ====================================================================
-- CGV10 Kerohanian & Keagamaan CMS Migration
-- File: supabase/migrations/202611250001_kerohanian_cms.sql
-- ====================================================================

begin;

-- 1. kerohanian_agendas
create table if not exists public.kerohanian_agendas (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null,
  category text not null check (category in ('islam', 'kristen', 'sosial')),
  category_label text not null default '',
  schedule_pattern text not null default '',
  event_time text not null default '',
  next_event_date date,
  upcoming_label text not null default '',
  location text not null default '',
  location_detail text not null default '',
  pic_name text not null default '',
  audience text not null default '',
  description text not null default '',
  is_featured boolean not null default false,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kerohanian_agendas_status_sort_idx
  on public.kerohanian_agendas (status, sort_order, created_at desc);

drop trigger if exists kerohanian_agendas_set_updated_at on public.kerohanian_agendas;
create trigger kerohanian_agendas_set_updated_at
  before update on public.kerohanian_agendas
  for each row execute function public.set_updated_at();

-- 2. kerohanian_facilities
create table if not exists public.kerohanian_facilities (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  category text not null check (category in ('islam', 'kristen')),
  type_label text not null default '',
  distance text not null default '',
  address text not null default '',
  schedule_summary text not null default '',
  facilities text[] not null default '{}',
  maps_url text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kerohanian_facilities_active_sort_idx
  on public.kerohanian_facilities (is_active, sort_order, created_at desc);

drop trigger if exists kerohanian_facilities_set_updated_at on public.kerohanian_facilities;
create trigger kerohanian_facilities_set_updated_at
  before update on public.kerohanian_facilities
  for each row execute function public.set_updated_at();

-- 3. kerohanian_coordinators
create table if not exists public.kerohanian_coordinators (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  role text not null,
  sub_category text not null check (sub_category in ('Islam', 'Kristen', 'Sosial')),
  phone_wa text not null default '',
  display_phone text not null default '',
  address text not null default '',
  initials text not null default '',
  photo_url text not null default '',
  focus_areas text[] not null default '{}',
  greeting_message text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kerohanian_coordinators_active_sort_idx
  on public.kerohanian_coordinators (is_active, sort_order, created_at desc);

drop trigger if exists kerohanian_coordinators_set_updated_at on public.kerohanian_coordinators;
create trigger kerohanian_coordinators_set_updated_at
  before update on public.kerohanian_coordinators
  for each row execute function public.set_updated_at();

-- 4. kerohanian_guides
create table if not exists public.kerohanian_guides (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null,
  subtitle text not null default '',
  category text not null default 'umum' check (category in ('islam', 'kristen', 'umum')),
  icon_key text not null default 'home' check (icon_key in ('home', 'heart', 'shield', 'users')),
  summary text not null default '',
  steps text[] not null default '{}',
  contact_pic text not null default '',
  cta_label text not null default '',
  cta_href text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kerohanian_guides_active_sort_idx
  on public.kerohanian_guides (is_active, sort_order, created_at desc);

drop trigger if exists kerohanian_guides_set_updated_at on public.kerohanian_guides;
create trigger kerohanian_guides_set_updated_at
  before update on public.kerohanian_guides
  for each row execute function public.set_updated_at();

-- 5. kerohanian_faqs
create table if not exists public.kerohanian_faqs (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  question text not null,
  answer text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kerohanian_faqs_active_sort_idx
  on public.kerohanian_faqs (is_active, sort_order, created_at desc);

drop trigger if exists kerohanian_faqs_set_updated_at on public.kerohanian_faqs;
create trigger kerohanian_faqs_set_updated_at
  before update on public.kerohanian_faqs
  for each row execute function public.set_updated_at();

-- ====================================================================
-- Row Level Security (Non-recursive, using security definer helpers)
-- ====================================================================

alter table public.kerohanian_agendas enable row level security;
alter table public.kerohanian_facilities enable row level security;
alter table public.kerohanian_coordinators enable row level security;
alter table public.kerohanian_guides enable row level security;
alter table public.kerohanian_faqs enable row level security;

-- kerohanian_agendas policies
drop policy if exists "kerohanian_agendas_public_select" on public.kerohanian_agendas;
create policy "kerohanian_agendas_public_select" on public.kerohanian_agendas
  for select to anon, authenticated
  using (status = 'published');

drop policy if exists "kerohanian_agendas_admin_select" on public.kerohanian_agendas;
create policy "kerohanian_agendas_admin_select" on public.kerohanian_agendas
  for select to authenticated
  using (
    public.has_production_admin_role()
    or public.has_permission('content:read')
  );

drop policy if exists "kerohanian_agendas_admin_insert" on public.kerohanian_agendas;
create policy "kerohanian_agendas_admin_insert" on public.kerohanian_agendas
  for insert to authenticated
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_agendas_admin_update" on public.kerohanian_agendas;
create policy "kerohanian_agendas_admin_update" on public.kerohanian_agendas
  for update to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  )
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_agendas_admin_delete" on public.kerohanian_agendas;
create policy "kerohanian_agendas_admin_delete" on public.kerohanian_agendas
  for delete to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

-- kerohanian_facilities policies
drop policy if exists "kerohanian_facilities_public_select" on public.kerohanian_facilities;
create policy "kerohanian_facilities_public_select" on public.kerohanian_facilities
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "kerohanian_facilities_admin_select" on public.kerohanian_facilities;
create policy "kerohanian_facilities_admin_select" on public.kerohanian_facilities
  for select to authenticated
  using (
    public.has_production_admin_role()
    or public.has_permission('content:read')
  );

drop policy if exists "kerohanian_facilities_admin_insert" on public.kerohanian_facilities;
create policy "kerohanian_facilities_admin_insert" on public.kerohanian_facilities
  for insert to authenticated
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_facilities_admin_update" on public.kerohanian_facilities;
create policy "kerohanian_facilities_admin_update" on public.kerohanian_facilities
  for update to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  )
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_facilities_admin_delete" on public.kerohanian_facilities;
create policy "kerohanian_facilities_admin_delete" on public.kerohanian_facilities
  for delete to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

-- kerohanian_coordinators policies
drop policy if exists "kerohanian_coordinators_public_select" on public.kerohanian_coordinators;
create policy "kerohanian_coordinators_public_select" on public.kerohanian_coordinators
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "kerohanian_coordinators_admin_select" on public.kerohanian_coordinators;
create policy "kerohanian_coordinators_admin_select" on public.kerohanian_coordinators
  for select to authenticated
  using (
    public.has_production_admin_role()
    or public.has_permission('content:read')
  );

drop policy if exists "kerohanian_coordinators_admin_insert" on public.kerohanian_coordinators;
create policy "kerohanian_coordinators_admin_insert" on public.kerohanian_coordinators
  for insert to authenticated
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_coordinators_admin_update" on public.kerohanian_coordinators;
create policy "kerohanian_coordinators_admin_update" on public.kerohanian_coordinators
  for update to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  )
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_coordinators_admin_delete" on public.kerohanian_coordinators;
create policy "kerohanian_coordinators_admin_delete" on public.kerohanian_coordinators
  for delete to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

-- kerohanian_guides policies
drop policy if exists "kerohanian_guides_public_select" on public.kerohanian_guides;
create policy "kerohanian_guides_public_select" on public.kerohanian_guides
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "kerohanian_guides_admin_select" on public.kerohanian_guides;
create policy "kerohanian_guides_admin_select" on public.kerohanian_guides
  for select to authenticated
  using (
    public.has_production_admin_role()
    or public.has_permission('content:read')
  );

drop policy if exists "kerohanian_guides_admin_insert" on public.kerohanian_guides;
create policy "kerohanian_guides_admin_insert" on public.kerohanian_guides
  for insert to authenticated
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_guides_admin_update" on public.kerohanian_guides;
create policy "kerohanian_guides_admin_update" on public.kerohanian_guides
  for update to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  )
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_guides_admin_delete" on public.kerohanian_guides;
create policy "kerohanian_guides_admin_delete" on public.kerohanian_guides
  for delete to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

-- kerohanian_faqs policies
drop policy if exists "kerohanian_faqs_public_select" on public.kerohanian_faqs;
create policy "kerohanian_faqs_public_select" on public.kerohanian_faqs
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "kerohanian_faqs_admin_select" on public.kerohanian_faqs;
create policy "kerohanian_faqs_admin_select" on public.kerohanian_faqs
  for select to authenticated
  using (
    public.has_production_admin_role()
    or public.has_permission('content:read')
  );

drop policy if exists "kerohanian_faqs_admin_insert" on public.kerohanian_faqs;
create policy "kerohanian_faqs_admin_insert" on public.kerohanian_faqs
  for insert to authenticated
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_faqs_admin_update" on public.kerohanian_faqs;
create policy "kerohanian_faqs_admin_update" on public.kerohanian_faqs
  for update to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  )
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_faqs_admin_delete" on public.kerohanian_faqs;
create policy "kerohanian_faqs_admin_delete" on public.kerohanian_faqs
  for delete to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

-- ====================================================================
-- Idempotent Seed Data (synced with lib/kerohanian-data.ts)
-- ====================================================================

insert into public.kerohanian_agendas (
  slug, title, category, category_label, schedule_pattern, event_time,
  upcoming_label, location, location_detail, pic_name, audience,
  description, is_featured, status, sort_order
) values
  (
    'pengajian-rutin-ibu-ibu',
    'Pengajian & Majelis Ta''lim Ibu-Ibu RT 010',
    'islam',
    'Kajian Islam',
    'Setiap Hari Sabtu Pekan ke-2 & ke-4',
    '16:00 - 17:30 WIB (Ba''da Ashar)',
    'Sabtu mendatang',
    'Kediaman Warga Bergilir / Fasum RT 010',
    'Info tuan rumah diumumkan rutin di grup WA Ibu-ibu RT 010',
    'Ibu Liza Astuti (Koordinator Keagamaan Islam)',
    'Ibu-ibu & Remaja Putri RT 010',
    'Pembacaan Surat Yasin, Tahlil, dilanjutkan kajian fiqih keluarga praktis dan ramah tamah mempererat silaturahmi antarwarga.',
    true,
    'published',
    10
  ),
  (
    'persekutuan-doa-keluarga',
    'Persekutuan Doa & Ibadah Syukur Warga Kristen',
    'kristen',
    'Persekutuan Doa',
    'Setiap Hari Jumat Pekan ke-1 & ke-3',
    '19:30 - 21:00 WIB',
    'Jumat mendatang',
    'Kediaman Warga Bergilir',
    'Tuan rumah bergantian antarwarga Kristiani RT 010',
    'Ibu Nani Susi Mutiasari (Koordinator Keagamaan Kristen)',
    'Seluruh Keluarga Warga Kristiani RT 010',
    'Ibadah puji-pujian, perenungan firman Tuhan, serta doa syafaat bersama untuk kerukunan, kesehatan, dan keberkahan lingkungan CGV10.',
    true,
    'published',
    20
  ),
  (
    'pengajian-bapak-bapak-yasinan',
    'Kajian Malam & Yasinan Bapak-Bapak',
    'islam',
    'Kajian Islam',
    'Setiap Kamis Malam (Malam Jumat)',
    '19:45 WIB - selesai (Ba''da Isya)',
    '',
    'Musholla Terdekat / Rumah Warga',
    'Konfirmasi titik kumpul dibagikan di grup RT 010',
    'Bpk. Doddy Dharma (Ketua RT) / Ibu Liza Astuti',
    'Bapak-bapak & Pemuda Muslim RT 010',
    'Tadarus bersama, pembacaan surat Yasin & doa arwah leluhur, serta bincang santai kerukunan warga pasca-ibadah.',
    false,
    'published',
    30
  ),
  (
    'maghrib-mengaji-anak',
    'TPA & Maghrib Mengaji Anak-Anak',
    'islam',
    'Edukasi Anak',
    'Senin s/d Kamis Sore',
    '18:15 - 19:15 WIB (Antara Maghrib & Isya)',
    '',
    'Musholla Al-Hidayah / Fasum',
    '',
    'Ustadz Pembimbing & Seksi Keagamaan',
    'Anak-anak & Remaja Usia 5 - 13 Tahun',
    'Bimbingan Iqra'', tahsin Al-Qur''an, hafalan doa harian, dan adab islami dalam kehidupan bertetangga.',
    false,
    'published',
    40
  ),
  (
    'ibadah-natal-paskah-lingkungan',
    'Peringatan Natal Bersama & Paskah Warga',
    'kristen',
    'Hari Besar Kristen',
    'Agenda Tahunan Menjelang Hari Raya',
    'Menyesuaikan Jadwal Panitia',
    '',
    'Fasum / Aula Serbaguna RT 010',
    '',
    'Panitia Perayaan Natal/Paskah RT 010',
    'Keluarga Kristiani & Terbuka untuk Kerukunan Warga',
    'Ibadah perayaan sukacita, ramah tamah kebersamaan, dan tukar kado keluarga untuk memupuk kasih persaudaraan.',
    false,
    'published',
    50
  ),
  (
    'bakti-sosial-kerukunan',
    'Aksi Kasih & Bakti Sosial Kerukunan Warga',
    'sosial',
    'Lintas Warga',
    'Menjelang Ramadan & Akhir Tahun',
    '08:00 WIB - Selesai',
    '',
    'Sekretariat RT 010 Cipta Green Ville',
    '',
    'Seksi Sosial & Kolaborasi Bidang Keagamaan',
    'Seluruh Warga RT 010 / RW 021',
    'Penyaluran paket sembako, santunan anak yatim & lansia dhuafa di sekitar lingkungan, melibatkan kepedulian seluruh warga tanpa membedakan latar belakang.',
    true,
    'published',
    60
  )
on conflict (slug) do nothing;

insert into public.kerohanian_facilities (
  slug, name, category, type_label, distance, address,
  schedule_summary, facilities, maps_url, notes, is_active, sort_order
) values
  (
    'musholla-al-hidayah',
    'Musholla Al-Hidayah',
    'islam',
    'Musholla Lingkungan',
    '± 250 meter (3 menit jalan kaki)',
    'Area Fasum Komplek Cipta Green Ville',
    'Sholat 5 Waktu berjamaah, Maghrib Mengaji, Kajian Subuh Ahad',
    array['Ruang Sholat Ber-AC', 'Tempat Wudhu Nyaman', 'Area Parkir Motor', 'Sound System Ramah'],
    'https://maps.google.com/?q=Cipta+Green+Ville+Batam',
    'Akses sangat dekat dari seluruh blok cluster RT 010.',
    true,
    10
  ),
  (
    'masjid-jami-nurul-iman',
    'Masjid Jami'' Nurul Iman',
    'islam',
    'Masjid Utama Kawasan',
    '± 850 meter (2 menit berkendara)',
    'Jl. Utama Kawasan Cipta Green Ville, Batam Kota',
    'Sholat Jumat Berjamaah (Kapasitas 600 Jamaah), Sholat Tarawih, Sholat Ied',
    array['Ruang Utama Luas', 'Parkir Mobil & Motor Lapang', 'Pendingin Ruangan', 'Akses Difabel'],
    'https://maps.google.com/?q=Masjid+Cipta+Green+Ville+Batam',
    'Rekomendasi pelaksanaan Sholat Jumat dan Hari Raya Idul Fitri / Adha.',
    true,
    20
  ),
  (
    'gereja-sekitar-cgv',
    'Gereja & Pos Pelayanan Ibadah Terdekat',
    'kristen',
    'Gereja & Persekutuan',
    '± 1.8 km (5-7 menit berkendara)',
    'Kawasan Batam Centre & Sekitar Tembesi / Batam Kota',
    'Kebaktian Minggu Pagi (08:00 & 10:00 WIB), Kebaktian Sore (17:00 WIB), Sekolah Minggu',
    array['Gedung Ibadah Representatif', 'Ruang Sekolah Minggu Anak', 'Area Konseling Keluarga'],
    'https://maps.google.com/?q=Gereja+Batam+Centre',
    'Warga yang memerlukan koordinasi transportasi bersama untuk kebaktian Minggu dapat menghubungi Koordinator Kristen.',
    true,
    30
  )
on conflict (slug) do nothing;

insert into public.kerohanian_coordinators (
  slug, name, role, sub_category, phone_wa, display_phone,
  address, initials, photo_url, focus_areas, greeting_message, is_active, sort_order
) values
  (
    'keagamaan-islam-liza-astuti',
    'Ibu Liza Astuti',
    'Koordinator Bidang Keagamaan Islam',
    'Islam',
    '6281266103715',
    '0812-6610-3715',
    'Cluster Colosseum, RT 010 / RW 021',
    'LA',
    '',
    array[
      'Kajian & Pengajian Rutin Warga',
      'Peringatan Hari Besar Islam (PHBI)',
      'Koordinasi Fardhu Kifayah & Layanan Duka',
      'Khataman Qur''an & Maghrib Mengaji'
    ],
    'Halo Bu Liza, saya warga RT 010 Cipta Green Ville, ingin berkoordinasi mengenai kegiatan keagamaan / syukuran.',
    true,
    10
  ),
  (
    'keagamaan-kristen-nani-susi-mutiasari',
    'Ibu Nani Susi Mutiasari',
    'Koordinator Bidang Keagamaan Kristen',
    'Kristen',
    '6281266103715',
    '0812-6610-3715',
    'RT 010 / RW 021 Cipta Green Ville',
    'NM',
    '',
    array[
      'Persekutuan Doa & Family Fellowship',
      'Ibadah Syukur Rumah Baru / Keluarga',
      'Peringatan Natal & Paskah Bersama Warga',
      'Layanan Kunjungan Doa & Penghiburan Duka'
    ],
    'Halo Bu Nani Susi, saya warga RT 010 Cipta Green Ville, ingin berkoordinasi mengenai kegiatan persekutuan / ibadah warga.',
    true,
    20
  )
on conflict (slug) do nothing;

insert into public.kerohanian_guides (
  slug, title, subtitle, category, icon_key, summary, steps,
  contact_pic, cta_label, cta_href, is_active, sort_order
) values
  (
    'layanan-syukuran',
    'Koordinasi Tasyakuran & Ibadah Syukur Rumah',
    'Pindah rumah baru, kelahiran putra/putri, aqiqah, atau syukuran keluarga',
    'umum',
    'home',
    'Pengurus RT dan seksi keagamaan siap membantu kelancaran acara syukuran warga, mulai dari izin lingkungan hingga koordinasi doa bersama.',
    array[
      'Hubungi Koordinator Keagamaan sesuai keyakinan minimal H-3 sebelum acara.',
      'Informasikan perkiraan waktu, alamat blok/unit, dan kebutuhan parkir tamu.',
      'Pengurus akan mengumumkan himbauan ramah kepada tetangga terdekat agar lingkungan tetap tertib dan saling mendukung.',
      'Bagi warga yang membutuhkan pemandu doa / tahlil / puji-pujian, koordinator siap memfasilitasi.'
    ],
    'Bu Liza Astuti / Bu Nani Susi Mutiasari',
    'Ajukan Koordinasi',
    '/layanan/#form-layanan',
    true,
    10
  ),
  (
    'layanan-kedukaan',
    'Siaga Tanggap Duka & Layanan Fardhu Kifayah',
    'Bantuan darurat keluarga warga yang mengalami musibah berpulang',
    'umum',
    'shield',
    'Wujud kepedulian tertinggi bertetangga: RT 010 bergerak cepat memberikan pendampingan keluarga, peralatan duka, dan doa bersama.',
    array[
      'Segera hubungi Ketua RT (0812-6610-3715) atau Koordinator Keagamaan 24 Jam.',
      'Tim RT langsung menyiapkan inventaris duka: tenda darurat, kursi warga, sound system, bendera kuning, dan pengumuman siaga warga.',
      'Untuk warga Muslim: Pendampingan fardhu kifayah (pemulasaraan jenazah, kafan, ambulans, koordinasi TPU).',
      'Untuk warga Kristiani: Pendampingan ibadah penghiburan keluarga berduka, koordinasi persemayaman, dan pemakaman.'
    ],
    'Ketua RT & Koordinator Bidang Keagamaan',
    'Hubungi Siaga Duka',
    'https://wa.me/6281266103715?text=Halo%20Pengurus%20RT%20010%2C%20mohon%20bantuan%20siaga%20tanggap%20duka%20di%20lingkungan%20Cipta%20Green%20Ville.',
    true,
    20
  ),
  (
    'layanan-donasi-infaq',
    'Kotak Kebajikan, Infaq & Santunan Kasih',
    'Penyaluran bantuan kemanusiaan dan kepedulian sosial secara transparan',
    'umum',
    'heart',
    'Dana santunan dikelola khusus oleh seksi sosial-keagamaan untuk warga sakit, janda/yatim, dan pekerja lingkungan (security & kebersihan).',
    array[
      'Warga dapat menyalurkan infaq/donasi kasih via rekening kas resmi RT 010.',
      'Berikan keterangan transfer: ''Infaq Keagamaan'' atau ''Donasi Sosial Kasih''.',
      'Konfirmasi donasi tercatat transparan dan dilaporkan berkala di menu Laporan Keuangan RT.',
      'Penyaluran bantuan dilakukan dengan musyawarah terbuka pengurus RT.'
    ],
    'Bendahara RT & Koordinator Keagamaan',
    'Lihat Transparansi Kas',
    '/keuangan/',
    true,
    30
  )
on conflict (slug) do nothing;

insert into public.kerohanian_faqs (
  slug, question, answer, is_active, sort_order
) values
  (
    'faq-kegiatan-umum',
    'Apakah warga non-Muslim boleh menghadiri kegiatan warga umum?',
    'Sangat boleh. Kegiatan sosial kemasyarakatan, gotong royong, peringatan HUT RI, silaturahmi halal bihalal, maupun syukuran lingkungan terbuka untuk seluruh warga tanpa membedakan latar belakang keyakinan.',
    true,
    10
  ),
  (
    'faq-tuan-rumah',
    'Bagaimana cara mendaftarkan kediaman kami sebagai tuan rumah pengajian/persekutuan doa?',
    'Silakan hubungi Bu Liza Astuti (untuk pengajian Muslim) atau Bu Nani Susi Mutiasari (untuk persekutuan doa Kristiani). Jadwal akan disesuaikan dengan kalender giliran warga.',
    true,
    20
  ),
  (
    'faq-tanggap-duka',
    'Jika ada keluarga yang sakit keras atau berduka, ke mana kami harus melapor?',
    'Segera kontak WhatsApp Ketua RT atau Koordinator Keagamaan. Seluruh jajaran pengurus RT 010 siap siaga 24 jam untuk membantu administrasi, pendampingan, maupun koordinasi bantuan warga.',
    true,
    30
  )
on conflict (slug) do nothing;

commit;
