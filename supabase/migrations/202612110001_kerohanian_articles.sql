-- ====================================================================
-- CGV10 Kerohanian & Keagamaan — Article-Only CMS Migration
-- File: supabase/migrations/202612110001_kerohanian_articles.sql
-- ====================================================================

begin;

create table if not exists public.kerohanian_articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  category text not null default 'umum' check (category in ('islam', 'kristen', 'umum')),
  category_label text not null default 'Kerukunan & Refleksi',
  excerpt text not null default '',
  body text not null default '',
  author_name text not null default 'Bidang Keagamaan RT 010',
  cover_image_url text not null default '',
  cover_image_alt text not null default '',
  is_featured boolean not null default false,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz default now(),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kerohanian_articles_status_published_idx
  on public.kerohanian_articles (status, published_at desc, created_at desc);

drop trigger if exists kerohanian_articles_set_updated_at on public.kerohanian_articles;
create trigger kerohanian_articles_set_updated_at
  before update on public.kerohanian_articles
  for each row execute function public.set_updated_at();

alter table public.kerohanian_articles enable row level security;

drop policy if exists "kerohanian_articles_public_select" on public.kerohanian_articles;
create policy "kerohanian_articles_public_select" on public.kerohanian_articles
  for select to anon, authenticated
  using (status = 'published');

drop policy if exists "kerohanian_articles_admin_select" on public.kerohanian_articles;
create policy "kerohanian_articles_admin_select" on public.kerohanian_articles
  for select to authenticated
  using (
    public.has_production_admin_role()
    or public.has_permission('content:read')
  );

drop policy if exists "kerohanian_articles_admin_insert" on public.kerohanian_articles;
create policy "kerohanian_articles_admin_insert" on public.kerohanian_articles
  for insert to authenticated
  with check (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

drop policy if exists "kerohanian_articles_admin_update" on public.kerohanian_articles;
create policy "kerohanian_articles_admin_update" on public.kerohanian_articles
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

drop policy if exists "kerohanian_articles_admin_delete" on public.kerohanian_articles;
create policy "kerohanian_articles_admin_delete" on public.kerohanian_articles
  for delete to authenticated
  using (
    public.has_permission('content:write')
    or public.has_permission('content:approve')
    or public.has_role('super_admin')
    or public.has_role('ketua_rt')
    or public.has_role('sekretaris')
  );

-- Seed: 1 example article
insert into public.kerohanian_articles (
  slug,
  title,
  category,
  category_label,
  excerpt,
  body,
  author_name,
  cover_image_url,
  cover_image_alt,
  is_featured,
  status,
  published_at
) values (
  'merawat-harmoni-dan-kepedulian-antarwarga-cgv10',
  'Merawat Harmoni dan Kepedulian Antarwarga di Cipta Green Ville',
  'umum',
  'Kerukunan & Refleksi',
  'Refleksi singkat tentang bagaimana saling menyapa, menghormati ibadah tetangga, dan menjaga empati menjadi fondasi lingkungan yang rukun dan menenteramkan.',
  E'Lingkungan yang nyaman tidak hanya dibangun oleh jalan yang rapi dan gerbang yang aman, tetapi juga oleh suasana batin warganya yang saling menghormati. Di RT 010 / RW 021 Cipta Green Ville, keberagaman keyakinan justru menjadi ruang belajar bersama untuk menumbuhkan toleransi yang nyata dalam keseharian.\n\nSikap sederhana seperti saling menyapa saat berpapasan, menjaga ketenangan ketika tetangga sedang melaksanakan ibadah atau pengajian keluarga, serta ikut mengabarkan kondisi warga yang sakit merupakan wujud iman yang hidup di tengah masyarakat. Kepedulian kecil semacam ini membuat setiap rumah merasa diterima dan dijaga.\n\nMelalui rubrik artikel kerohanian di Portal CGV10, Bidang Keagamaan mengajak seluruh warga untuk terus berbagi renungan, catatan kebaikan, dan hikmah kehidupan bertetangga. Semoga setiap tulisan yang hadir menjadi pengingat hangat bahwa kedamaian lingkungan berawal dari hati yang tulus peduli.',
  'Bidang Keagamaan RT 010',
  '',
  '',
  true,
  'published',
  now()
)
on conflict (slug) do nothing;

commit;
