"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  defaultCategoryLabel,
  defaultKerohanianArticles,
  formatArticleDate,
  getArticleReadTime,
  slugifyKerohanian,
  type ArticleCategory,
  type ArticleStatus,
  type DbKerohanianArticleRow,
} from "@/lib/kerohanian-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  ProductionActionButton,
  ProductionAdminShell,
  ProductionMetricCard,
  ProductionPageIntro,
  ProductionPanel,
  ProductionPanelHeader,
  ProductionStatusPill,
  cx,
} from "../production-admin-components";

type StatusFilter = "all" | ArticleStatus;
type CategoryFilter = "all" | ArticleCategory;

type Profile = {
  id: string;
  display_name: string;
  email: string | null;
  status: "invited" | "active" | "suspended";
};

type RoleRow = {
  role: string;
};

type PermissionRow = {
  permission: string;
};

type ArticleFormState = {
  id: string | null;
  title: string;
  category: ArticleCategory;
  categoryLabel: string;
  authorName: string;
  excerpt: string;
  body: string;
  coverImageUrl: string;
  coverImageAlt: string;
  isFeatured: boolean;
  status: ArticleStatus;
};

const emptyForm: ArticleFormState = {
  id: null,
  title: "",
  category: "umum",
  categoryLabel: "Kerukunan & Refleksi",
  authorName: "Bidang Keagamaan RT 010",
  excerpt: "",
  body: "",
  coverImageUrl: "",
  coverImageAlt: "",
  isFeatured: false,
  status: "published",
};

const fieldClass =
  "min-h-11 w-full rounded-[10px] border border-black/10 bg-white px-3 py-2 text-sm font-medium text-foreground outline-none transition-colors duration-200 placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15";

const labelClass = "mb-1.5 block text-xs font-bold uppercase tracking-[0.08em] text-muted";

const writeAllowedRoles = new Set(["super_admin", "ketua_rt", "sekretaris"]);

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

function buildUniqueSlug(title: string): string {
  const base = slugifyKerohanian(title) || "artikel-kerohanian";
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base}-${suffix}`;
}

export function KerohanianAdminClient() {
  const supabase = useMemo(() => {
    try {
      return getSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const [userLabel, setUserLabel] = useState("Admin CGV10");
  const [roleLabel, setRoleLabel] = useState("Memuat role...");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null,
  );

  const [articles, setArticles] = useState<DbKerohanianArticleRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ArticleFormState>(emptyForm);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);

  const loadFallbackPreview = useCallback(() => {
    setArticles(
      defaultKerohanianArticles.map((item) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        category: item.category,
        category_label: item.categoryLabel,
        excerpt: item.excerpt,
        body: item.body,
        author_name: item.authorName,
        cover_image_url: item.coverImageUrl ?? "",
        cover_image_alt: item.coverImageAlt ?? "",
        is_featured: Boolean(item.isFeatured),
        status: item.status,
        published_at: item.publishedAt,
      })),
    );
  }, []);

  const loadArticlesData = useCallback(async () => {
    if (!supabase) {
      setAccessError("Konfigurasi Supabase belum tersedia.");
      setLoadingData(false);
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const activeUser = sessionData?.session?.user ?? null;

      if (!activeUser) {
        setAccessError("Sesi login admin tidak ditemukan.");
        setLoadingData(false);
        return;
      }

      const [{ data: profileData }, { data: roleData }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, display_name, email, status")
          .eq("id", activeUser.id)
          .maybeSingle<Profile>(),
        supabase.from("user_roles").select("role").eq("user_id", activeUser.id),
      ]);

      const roles = ((roleData ?? []) as RoleRow[]).map((r) => r.role);
      setUserLabel(profileData?.display_name || profileData?.email || activeUser.email || "Admin");
      setRoleLabel(roles.join(", ") || "Pengurus");
      setIsSuperAdmin(roles.includes("super_admin"));

      const { data: permData } = roles.length
        ? await supabase.from("role_permissions").select("permission").in("role", roles)
        : { data: [] };

      const permissions = new Set(((permData ?? []) as PermissionRow[]).map((p) => p.permission));
      const hasWritePerm =
        permissions.has("content:write") ||
        permissions.has("content:approve") ||
        roles.some((r) => writeAllowedRoles.has(r));
      setCanWrite(hasWritePerm);

      const { data, error } = await supabase
        .from("kerohanian_articles")
        .select("*")
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false });

      if (isMissingTableError(error)) {
        setAccessError(null);
        setMigrationMissing(true);
        setCanWrite(false);
        loadFallbackPreview();
        setLoadingData(false);
        return;
      }

      if (error) throw error;

      setMigrationMissing(false);
      setAccessError(null);
      setArticles((data ?? []) as DbKerohanianArticleRow[]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memuat artikel kerohanian.";
      setAccessError(msg);
    } finally {
      setLoadingData(false);
    }
  }, [supabase, loadFallbackPreview]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadArticlesData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadArticlesData]);

  function notify(tone: "ok" | "err", text: string) {
    setStatusNotice({ tone, text });
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }

  function openEdit(row: DbKerohanianArticleRow) {
    setForm({
      id: row.id,
      title: row.title,
      category: row.category,
      categoryLabel: row.category_label,
      authorName: row.author_name,
      excerpt: row.excerpt,
      body: row.body,
      coverImageUrl: row.cover_image_url,
      coverImageAlt: row.cover_image_alt,
      isFeatured: row.is_featured,
      status: row.status,
    });
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !canWrite) return;
    if (!form.title.trim() || !form.body.trim()) {
      notify("err", "Judul dan isi artikel wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const cleanBody = form.body.trim();
      const autoExcerpt =
        form.excerpt.trim() ||
        cleanBody.split(/\n{2,}/)[0]?.slice(0, 180) ||
        "";

      const payload = {
        title: form.title.trim(),
        category: form.category,
        category_label: form.categoryLabel.trim() || defaultCategoryLabel(form.category),
        author_name: form.authorName.trim() || "Bidang Keagamaan RT 010",
        excerpt: autoExcerpt,
        body: cleanBody,
        cover_image_url: form.coverImageUrl.trim(),
        cover_image_alt: form.coverImageAlt.trim(),
        is_featured: form.isFeatured,
        status: form.status,
        published_at: form.status === "published" ? new Date().toISOString() : null,
      };

      if (form.id) {
        const { error } = await supabase
          .from("kerohanian_articles")
          .update(payload)
          .eq("id", form.id);
        if (error) throw error;
        notify("ok", "Artikel kerohanian berhasil diperbarui.");
      } else {
        const { error } = await supabase
          .from("kerohanian_articles")
          .insert({ ...payload, slug: buildUniqueSlug(form.title) });
        if (error) throw error;
        notify("ok", "Artikel kerohanian baru berhasil ditambahkan.");
      }

      setShowForm(false);
      setForm(emptyForm);
      await loadArticlesData();
    } catch (err: unknown) {
      notify("err", err instanceof Error ? err.message : "Gagal menyimpan artikel.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(row: DbKerohanianArticleRow) {
    if (!supabase || !canWrite) return;
    const nextStatus: ArticleStatus = row.status === "published" ? "archived" : "published";
    const { error } = await supabase
      .from("kerohanian_articles")
      .update({
        status: nextStatus,
        published_at: nextStatus === "published" ? row.published_at || new Date().toISOString() : row.published_at,
      })
      .eq("id", row.id);
    if (error) {
      notify("err", error.message);
    } else {
      notify("ok", nextStatus === "published" ? "Artikel ditayangkan." : "Artikel diarsipkan.");
      await loadArticlesData();
    }
  }

  async function confirmDelete() {
    if (!supabase || !canWrite || !pendingDelete) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("kerohanian_articles")
        .delete()
        .eq("id", pendingDelete.id);
      if (error) throw error;
      notify("ok", `Artikel "${pendingDelete.title}" berhasil dihapus.`);
      setPendingDelete(null);
      await loadArticlesData();
    } catch (err: unknown) {
      notify("err", err instanceof Error ? err.message : "Gagal menghapus artikel.");
    } finally {
      setSaving(false);
    }
  }

  const publishedCount = articles.filter((a) => a.status === "published").length;
  const draftOrArchivedCount = articles.filter((a) => a.status !== "published").length;
  const islamCount = articles.filter((a) => a.category === "islam").length;
  const kristenUmumCount = articles.filter((a) => a.category !== "islam").length;

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((item) => {
      const okStatus = statusFilter === "all" || item.status === statusFilter;
      const okCategory = categoryFilter === "all" || item.category === categoryFilter;
      const okSearch =
        q === "" ||
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.author_name.toLowerCase().includes(q);
      return okStatus && okCategory && okSearch;
    });
  }, [articles, statusFilter, categoryFilter, searchQuery]);

  return (
    <ProductionAdminShell
      active="kerohanian"
      title="Artikel Kerohanian"
      subtitle="Kelola artikel dan renungan bidang keagamaan"
      userLabel={userLabel}
      roleLabel={roleLabel}
      isSuperAdmin={isSuperAdmin}
      action={
        <div className="flex items-center gap-2">
          <ProductionActionButton href="/kerohanian/">
            Lihat Halaman Publik
          </ProductionActionButton>
          <ProductionActionButton onClick={() => void loadArticlesData()} primary>
            Muat Ulang
          </ProductionActionButton>
        </div>
      }
    >
      <ProductionPageIntro
        eyebrow="Bidang Keagamaan & Kerohanian"
        title="Artikel Kerohanian Warga"
        text="Tulis, sunting, dan tayangkan artikel keagamaan serta renungan kerukunan untuk halaman publik /kerohanian/."
        side={
          <ProductionStatusPill>
            {migrationMissing
              ? "Review: Setup SQL Diperlukan"
              : canWrite
                ? "OK: Akses Edit Aktif"
                : "Read-only"}
          </ProductionStatusPill>
        }
      />

      {statusNotice ? (
        <div
          role="status"
          aria-live="polite"
          className={cx(
            "mb-4 flex items-center justify-between gap-3 rounded-xl border p-3.5 text-sm font-semibold shadow-sm",
            statusNotice.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800",
          )}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="cursor-pointer rounded-lg px-2 py-1 text-xs font-bold hover:bg-black/5"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {migrationMissing ? (
        <div
          role="status"
          className="mb-5 rounded-[16px] border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm"
        >
          <p className="font-bold">Tabel Supabase kerohanian_articles belum dibuat</p>
          <p className="mt-1 leading-6">
            Saat ini halaman menampilkan 1 contoh artikel lokal secara read-only. Jalankan migrasi{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold">
              supabase/migrations/202612110001_kerohanian_articles.sql
            </code>{" "}
            di Supabase SQL Editor untuk mengaktifkan penulisan dan publikasi artikel.
          </p>
        </div>
      ) : null}

      {accessError ? (
        <div
          role="alert"
          className="mb-5 rounded-[16px] border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800"
        >
          {accessError}
        </div>
      ) : null}

      {/* ── METRIC CARDS ── */}
      <section
        aria-label="Ringkasan artikel kerohanian"
        className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4"
      >
        <ProductionMetricCard
          label="Artikel Tayang"
          value={String(publishedCount)}
          helper={`Dari ${articles.length} total artikel`}
          icon="file"
          tone="green"
        />
        <ProductionMetricCard
          label="Draft & Arsip"
          value={String(draftOrArchivedCount)}
          helper="Belum atau selesai tayang"
          icon="calendar"
          tone="gold"
        />
        <ProductionMetricCard
          label="Artikel Islam"
          value={String(islamCount)}
          helper="Kategori Islam"
          icon="users"
          tone="blue"
        />
        <ProductionMetricCard
          label="Kristen & Umum"
          value={String(kristenUmumCount)}
          helper="Kristen & Kerukunan"
          icon="users"
          tone="dark"
        />
      </section>

      {/* ── ARTICLE MANAGEMENT PANEL ── */}
      <ProductionPanel>
        <ProductionPanelHeader
          title="Daftar Artikel Kerohanian"
          subtitle="Kelola artikel yang tampil pada halaman /kerohanian/."
          action={
            canWrite ? (
              <ProductionActionButton
                primary
                onClick={() => {
                  setForm(emptyForm);
                  setShowForm(true);
                }}
              >
                + Tulis Artikel
              </ProductionActionButton>
            ) : undefined
          }
        />

        {/* Filter Bar */}
        <div className="flex flex-col gap-3 border-y border-border bg-[#f8f6f0] px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["all", "Semua Status"],
                ["published", "Tayang"],
                ["draft", "Draft"],
                ["archived", "Arsip"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={cx(
                  "min-h-9 cursor-pointer rounded-full border px-3 text-xs font-bold transition-colors",
                  statusFilter === val
                    ? "border-primary bg-primary text-accent"
                    : "border-border bg-white text-muted hover:text-primary",
                )}
              >
                {label}
              </button>
            ))}

            <select
              aria-label="Filter kategori artikel"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              className="min-h-9 rounded-full border border-border bg-white px-3 text-xs font-bold text-foreground outline-none focus:border-primary"
            >
              <option value="all">Semua Kategori</option>
              <option value="islam">Islam</option>
              <option value="kristen">Kristen</option>
              <option value="umum">Umum &amp; Kerukunan</option>
            </select>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul atau penulis..."
            className="min-h-10 rounded-[10px] border border-black/10 bg-white px-3 text-xs font-semibold text-foreground outline-none focus:border-primary lg:w-64"
          />
        </div>

        <div className="space-y-5 p-5">
          {/* Create / Edit Form */}
          {showForm && canWrite ? (
            <form
              onSubmit={handleSave}
              className="space-y-4 rounded-2xl border border-primary/25 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                <h4 className="text-base font-bold text-primary">
                  {form.id ? "Edit Artikel Kerohanian" : "Tulis Artikel Kerohanian Baru"}
                </h4>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="cursor-pointer text-xs font-bold text-muted hover:text-foreground"
                >
                  Batal
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className={labelClass}>Judul Artikel *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                    placeholder="Contoh: Merawat Harmoni dan Kepedulian Antarwarga"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Kategori *</label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const nextCat = e.target.value as ArticleCategory;
                      setForm((s) => ({
                        ...s,
                        category: nextCat,
                        categoryLabel: defaultCategoryLabel(nextCat),
                      }));
                    }}
                    className={fieldClass}
                  >
                    <option value="umum">Umum &amp; Kerukunan</option>
                    <option value="islam">Islam</option>
                    <option value="kristen">Kristen</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Label Kategori</label>
                  <input
                    type="text"
                    value={form.categoryLabel}
                    onChange={(e) => setForm((s) => ({ ...s, categoryLabel: e.target.value }))}
                    placeholder="Kerukunan & Refleksi"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Penulis / Bidang</label>
                  <input
                    type="text"
                    value={form.authorName}
                    onChange={(e) => setForm((s) => ({ ...s, authorName: e.target.value }))}
                    placeholder="Bidang Keagamaan RT 010"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Status Publikasi</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((s) => ({ ...s, status: e.target.value as ArticleStatus }))
                    }
                    className={fieldClass}
                  >
                    <option value="published">Tayang (Published)</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Arsip (Archived)</option>
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelClass}>Ringkasan Singkat (Excerpt)</label>
                  <textarea
                    rows={2}
                    value={form.excerpt}
                    onChange={(e) => setForm((s) => ({ ...s, excerpt: e.target.value }))}
                    placeholder="Ringkasan 1-2 kalimat (jika dikosongkan akan diambil otomatis dari paragraf pertama)."
                    className={fieldClass}
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelClass}>Isi Artikel * (pisahkan paragraf dengan Enter 2x)</label>
                  <textarea
                    rows={8}
                    required
                    value={form.body}
                    onChange={(e) => setForm((s) => ({ ...s, body: e.target.value }))}
                    placeholder="Tulis isi artikel kerohanian secara lengkap di sini..."
                    className={fieldClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>URL Gambar Sampul (Opsional)</label>
                  <input
                    type="text"
                    value={form.coverImageUrl}
                    onChange={(e) => setForm((s) => ({ ...s, coverImageUrl: e.target.value }))}
                    placeholder="https://... atau /assets/..."
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Teks Alt Gambar (Opsional)</label>
                  <input
                    type="text"
                    value={form.coverImageAlt}
                    onChange={(e) => setForm((s) => ({ ...s, coverImageAlt: e.target.value }))}
                    placeholder="Deskripsi singkat gambar"
                    className={fieldClass}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm((s) => ({ ...s, isFeatured: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Tandai sebagai Artikel Pilihan</span>
                </label>

                <div className="flex gap-2">
                  <ProductionActionButton onClick={() => setShowForm(false)}>
                    Batal
                  </ProductionActionButton>
                  <ProductionActionButton type="submit" primary disabled={saving}>
                    {saving ? "Menyimpan..." : "Simpan Artikel"}
                  </ProductionActionButton>
                </div>
              </div>
            </form>
          ) : null}

          {/* Article List */}
          {loadingData ? (
            <p className="py-8 text-center text-sm font-semibold text-muted">
              Memuat artikel kerohanian...
            </p>
          ) : filteredArticles.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-white p-8 text-center text-sm font-semibold text-muted">
              Belum ada artikel kerohanian yang sesuai filter.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredArticles.map((row) => (
                <article
                  key={row.id}
                  className="flex flex-col justify-between rounded-[16px] border border-black/8 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold text-primary">
                          {row.category_label || defaultCategoryLabel(row.category)}
                        </span>
                        {row.is_featured ? (
                          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                            Pilihan
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={cx(
                          "rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                          row.status === "published"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : row.status === "draft"
                              ? "border-accent/35 bg-accent-soft text-foreground"
                              : "border-zinc-200 bg-zinc-100 text-zinc-700",
                        )}
                      >
                        {row.status === "published"
                          ? "Tayang"
                          : row.status === "draft"
                            ? "Draft"
                            : "Arsip"}
                      </span>
                    </div>

                    <h4 className="mt-3 text-base font-bold leading-snug text-foreground">
                      {row.title}
                    </h4>
                    <p className="mt-1 text-xs font-semibold text-muted">
                      {row.author_name} · {formatArticleDate(row.published_at)} ·{" "}
                      {getArticleReadTime(row.body)}
                    </p>
                    <p className="mt-2.5 line-clamp-3 text-xs leading-5 text-muted">
                      {row.excerpt}
                    </p>
                  </div>

                  {canWrite ? (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="cursor-pointer rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:border-primary/40 hover:text-primary"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(row)}
                        className="cursor-pointer rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary-soft"
                      >
                        {row.status === "published" ? "Arsipkan" : "Tayangkan"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ id: row.id, title: row.title })}
                        className="ml-auto cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        Hapus
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>
      </ProductionPanel>

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {pendingDelete ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus artikel kerohanian"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-foreground">Hapus artikel ini?</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Artikel <strong className="text-foreground">{pendingDelete.title}</strong> akan
              dihapus permanen dari database Kerohanian.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <ProductionActionButton onClick={() => setPendingDelete(null)}>
                Batal
              </ProductionActionButton>
              <button
                type="button"
                disabled={saving}
                onClick={() => void confirmDelete()}
                className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-[10px] bg-red-600 px-4 text-[13px] font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                {saving ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ProductionAdminShell>
  );
}
