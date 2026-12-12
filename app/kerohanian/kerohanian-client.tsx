"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
  defaultKerohanianArticles,
  formatArticleDate,
  getArticleParagraphs,
  getArticleReadTime,
  kerohanianArticleCategories,
  mapDbArticle,
  type ArticleCategory,
  type DbKerohanianArticleRow,
  type KerohanianArticle,
  type KerohanianArticleCategory,
} from "@/lib/kerohanian-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type KerohanianIconName =
  | "all"
  | "islam"
  | "kristen"
  | "umum"
  | "book"
  | "clock"
  | "user"
  | "share"
  | "search"
  | "check"
  | "close"
  | "arrowRight"
  | "whatsapp";

function KerohanianIcon({
  name,
  className = "h-4 w-4",
}: {
  name: KerohanianIconName;
  className?: string;
}) {
  if (name === "whatsapp") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
        <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z" />
      </svg>
    );
  }

  const paths: Record<Exclude<KerohanianIconName, "whatsapp">, string[]> = {
    all: ["M4 6.5h7v7H4zM13 6.5h7v7h-7zM4 15.5h7v4H4zM13 15.5h7v4h-7z"],
    islam: [
      "M15.5 17.5A6.5 6.5 0 0 1 9 6.5a6.5 6.5 0 1 0 9.5 8.5 6.5 6.5 0 0 1-3 2.5Z",
      "M17.5 6.5v3M16 8h3",
    ],
    kristen: ["M12 4v16M7.5 9h9"],
    umum: ["M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"],
    book: [
      "M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16H7a2.5 2.5 0 0 0-2.5 2.5V5.5Z",
      "M4.5 19.5A2.5 2.5 0 0 1 7 17h12.5",
    ],
    clock: ["M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "M12 8v4l2.5 1.5"],
    user: [
      "M19 20v-1.5a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4V20",
      "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
    ],
    share: [
      "M16.5 6a2.5 2.5 0 1 0 0-.01M7.5 12a2.5 2.5 0 1 0 0-.01M16.5 18a2.5 2.5 0 1 0 0-.01",
      "M9.7 10.9 14.3 7.1M9.7 13.1l4.6 3.8",
    ],
    search: ["M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20"],
    check: ["m5 12.5 4.5 4.5 9.5-9.5"],
    close: ["M6 6l12 12M18 6 6 18"],
    arrowRight: ["M5 12h14m-6-6 6 6-6 6"],
  };

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      {paths[name].map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}

function getCategoryBadgeClasses(category: ArticleCategory): string {
  if (category === "islam") {
    return "border border-primary/20 bg-primary-soft text-primary";
  }
  if (category === "kristen") {
    return "border border-border bg-cream text-foreground";
  }
  return "border border-accent/40 bg-accent-soft text-foreground";
}

export function KerohanianClient() {
  const supabase = useMemo(() => {
    try {
      return getSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const [articles, setArticles] = useState<KerohanianArticle[]>(defaultKerohanianArticles);
  const [activeCategory, setActiveCategory] = useState<KerohanianArticleCategory>("semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArticle, setSelectedArticle] = useState<KerohanianArticle | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    async function loadArticles() {
      try {
        const { data, error } = await supabase!
          .from("kerohanian_articles")
          .select(
            "id, slug, title, category, category_label, excerpt, body, author_name, cover_image_url, cover_image_alt, is_featured, status, published_at, updated_at",
          )
          .eq("status", "published")
          .order("is_featured", { ascending: false })
          .order("published_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false });

        if (!mounted || error || !data) {
          return;
        }

        setArticles((data as DbKerohanianArticleRow[]).map(mapDbArticle));
      } catch {
        // Fallback ke contoh artikel lokal bila migrasi belum diterapkan
      }
    }

    void loadArticles();
    return () => {
      mounted = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (!selectedArticle) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedArticle(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedArticle]);

  function showToast(message: string) {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3000);
  }

  function handleShareArticle(article: KerohanianArticle) {
    const shareText = `*ARTIKEL KEROHANIAN RT 010 CIPTA GREEN VILLE*\n\n*${article.title}*\nKategori: ${article.categoryLabel}\nPenulis: ${article.authorName}\n\n_${article.excerpt}_\n\nBaca selengkapnya di Portal CGV10:\nhttps://portalwargacgv.id/kerohanian/`;

    if (typeof navigator !== "undefined" && navigator.share) {
      navigator
        .share({
          title: article.title,
          text: shareText,
        })
        .catch(() => {});
      return;
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(shareText).then(
        () => showToast("Ringkasan artikel berhasil disalin untuk dibagikan."),
        () => showToast("Gagal menyalin ringkasan artikel."),
      );
    }
  }

  const categoryCounts = useMemo<Record<KerohanianArticleCategory, number>>(() => {
    return {
      semua: articles.length,
      islam: articles.filter((item) => item.category === "islam").length,
      kristen: articles.filter((item) => item.category === "kristen").length,
      umum: articles.filter((item) => item.category === "umum").length,
    };
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((item) => {
      const matchesCategory = activeCategory === "semua" || item.category === activeCategory;
      const matchesSearch =
        q === "" ||
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [articles, activeCategory, searchQuery]);

  return (
    <div>
      {/* ── TOAST NOTIFICATION ── */}
      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-accent/40 bg-primary px-4 py-3 text-sm font-semibold text-white shadow-2xl"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent-soft text-foreground">
            <KerohanianIcon name="check" className="h-4 w-4" />
          </span>
          <span>{toastMessage}</span>
        </div>
      ) : null}

      {/* ── BAND 1: HEADER EDITORIAL KEROHANIAN ── */}
      <section className="relative overflow-hidden border-b border-border bg-primary text-white">
        <div className="absolute inset-0 bg-[linear-gradient(135deg,#002d27_0%,#003d34_50%,#006d5b_100%)]" />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(90deg,rgba(255,255,255,0.14)_1px,transparent_1px),linear-gradient(0deg,rgba(255,255,255,0.1)_1px,transparent_1px)] [background-size:42px_42px]"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16 xl:px-10">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent-soft">
              Bidang Keagamaan &amp; Kerohanian · RT 010 / RW 021
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">
              Artikel &amp; Renungan Kerohanian Warga
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-white/84 sm:text-lg sm:leading-8">
              Ruang bacaan ringan berisi renungan iman, pesan kerukunan lintas agama, dan catatan
              kebajikan untuk mempererat silaturahmi warga Cipta Green Ville.
            </p>
          </div>
        </div>
      </section>

      {/* ── BAND 2: DAFTAR ARTIKEL KEROHANIAN ── */}
      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14 xl:px-10">
          {/* Filter & Search Bar */}
          <div className="mb-8 flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="tablist"
              aria-label="Filter kategori artikel kerohanian"
            >
              {kerohanianArticleCategories.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-sm ${
                      active
                        ? "border-primary bg-primary text-white shadow-sm"
                        : "border-border bg-surface text-muted hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    <KerohanianIcon name={cat.icon} className="h-4 w-4" />
                    <span>{cat.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active ? "bg-white/16 text-accent-soft" : "bg-background text-primary"
                      }`}
                    >
                      {categoryCounts[cat.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-76">
              <label htmlFor="kerohanian-article-search" className="sr-only">
                Cari artikel kerohanian
              </label>
              <input
                id="kerohanian-article-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau isi artikel..."
                className="min-h-11 w-full rounded-full border border-border bg-surface px-4 py-2.5 pl-10 pr-10 text-sm text-foreground placeholder:text-muted/80 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <KerohanianIcon
                name="search"
                className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-muted"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1.5 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-cream hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <KerohanianIcon name="close" className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>

          {/* Empty State */}
          {filteredArticles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-primary-soft text-primary">
                <KerohanianIcon name="book" className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-foreground">
                Belum ada artikel yang sesuai
              </h2>
              <p className="mt-2 text-sm text-muted">
                {articles.length === 0
                  ? "Artikel kerohanian baru akan segera hadir dari Bidang Keagamaan RT 010."
                  : "Coba ubah kata kunci pencarian atau pilih kategori artikel lainnya."}
              </p>
              {(activeCategory !== "semua" || searchQuery !== "") && articles.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory("semua");
                    setSearchQuery("");
                  }}
                  className="mt-5 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Reset Filter
                </button>
              ) : null}
            </div>
          ) : (
            /* Clean & Elegant Article Card Grid */
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredArticles.map((article) => (
                <article
                  key={article.id}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(0,61,52,0.08)]"
                >
                  {article.coverImageUrl ? (
                    <button
                      type="button"
                      onClick={() => setSelectedArticle(article)}
                      className="relative aspect-[16/9] w-full shrink-0 cursor-pointer overflow-hidden bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Image
                        src={article.coverImageUrl}
                        alt={article.coverImageAlt || article.title}
                        fill
                        unoptimized
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </button>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="h-1.5 w-full bg-gradient-to-r from-primary via-primary to-accent"
                    />
                  )}

                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${getCategoryBadgeClasses(article.category)}`}
                      >
                        <KerohanianIcon name={article.category} className="h-3.5 w-3.5" />
                        <span>{article.categoryLabel}</span>
                      </span>
                      <span className="text-xs font-semibold text-muted">
                        {formatArticleDate(article.publishedAt)}
                      </span>
                    </div>

                    <h2 className="mt-4">
                      <button
                        type="button"
                        onClick={() => setSelectedArticle(article)}
                        className="line-clamp-2 cursor-pointer text-left text-lg font-semibold leading-snug text-foreground transition-colors group-hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {article.title}
                      </button>
                    </h2>

                    <p className="mt-2.5 line-clamp-3 text-sm leading-6 text-muted">
                      {article.excerpt}
                    </p>

                    <div className="mt-4 flex items-center gap-3 text-xs text-muted">
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                        <KerohanianIcon name="user" className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate">{article.authorName}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <KerohanianIcon name="clock" className="h-3.5 w-3.5 text-primary" />
                        <span>{getArticleReadTime(article.body)}</span>
                      </span>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-border/70 pt-4">
                      <button
                        type="button"
                        onClick={() => setSelectedArticle(article)}
                        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <span>Baca Artikel</span>
                        <KerohanianIcon name="arrowRight" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareArticle(article)}
                        aria-label={`Bagikan ${article.title}`}
                        title="Bagikan artikel"
                        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <KerohanianIcon name="share" className="h-3.5 w-3.5" />
                        <span>Bagikan</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── FULL ARTICLE READER MODAL ── */}
      {selectedArticle ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Baca ${selectedArticle.title}`}
          onClick={() => setSelectedArticle(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <article
            onClick={(event) => event.stopPropagation()}
            className="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-border bg-surface px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${getCategoryBadgeClasses(selectedArticle.category)}`}
                  >
                    <KerohanianIcon name={selectedArticle.category} className="h-3.5 w-3.5" />
                    <span>{selectedArticle.categoryLabel}</span>
                  </span>
                  <span className="text-xs font-semibold text-muted">
                    {formatArticleDate(selectedArticle.publishedAt)} ·{" "}
                    {getArticleReadTime(selectedArticle.body)}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-semibold leading-snug text-foreground sm:text-2xl">
                  {selectedArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label="Tutup artikel"
                className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <KerohanianIcon name="close" className="h-4 w-4" />
                <span>Tutup</span>
              </button>
            </div>

            <div className="max-h-[calc(92vh-110px)] overflow-y-auto px-5 py-6 sm:px-8">
              {selectedArticle.coverImageUrl ? (
                <div className="relative mb-6 aspect-[16/9] w-full overflow-hidden rounded-2xl border border-border bg-cream">
                  <Image
                    src={selectedArticle.coverImageUrl}
                    alt={selectedArticle.coverImageAlt || selectedArticle.title}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
              ) : null}

              <p className="text-base font-semibold leading-7 text-foreground/90">
                {selectedArticle.excerpt}
              </p>

              <div className="mt-5 space-y-4 text-sm leading-7 text-muted sm:text-base sm:leading-8">
                {getArticleParagraphs(selectedArticle.body).map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
                <p className="text-xs font-semibold text-muted">
                  Penulis: <strong className="text-foreground">{selectedArticle.authorName}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => handleShareArticle(selectedArticle)}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <KerohanianIcon name="whatsapp" className="h-4 w-4" />
                  <span>Bagikan ke WhatsApp</span>
                </button>
              </div>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}
