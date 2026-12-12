/**
 * Data master, tipe CMS Supabase, mapper, dan utilitas artikel Kerohanian
 * RT 010 / RW 021 Cipta Green Ville.
 */

export type KerohanianArticleCategory = "semua" | "islam" | "kristen" | "umum";
export type ArticleCategory = "islam" | "kristen" | "umum";
export type ArticleStatus = "draft" | "published" | "archived";

export interface KerohanianArticle {
  id: string;
  slug: string;
  title: string;
  category: ArticleCategory;
  categoryLabel: string;
  excerpt: string;
  body: string;
  authorName: string;
  coverImageUrl?: string;
  coverImageAlt?: string;
  isFeatured?: boolean;
  status: ArticleStatus;
  publishedAt: string | null;
  updatedAt?: string;
}

export interface DbKerohanianArticleRow {
  id: string;
  slug: string;
  title: string;
  category: ArticleCategory;
  category_label: string;
  excerpt: string;
  body: string;
  author_name: string;
  cover_image_url: string;
  cover_image_alt: string;
  is_featured: boolean;
  status: ArticleStatus;
  published_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export const kerohanianArticleCategories: {
  id: KerohanianArticleCategory;
  label: string;
  icon: "all" | "islam" | "kristen" | "umum";
}[] = [
  { id: "semua", label: "Semua Artikel", icon: "all" },
  { id: "islam", label: "Islam", icon: "islam" },
  { id: "kristen", label: "Kristen", icon: "kristen" },
  { id: "umum", label: "Umum & Kerukunan", icon: "umum" },
];

export const defaultKerohanianArticles: KerohanianArticle[] = [
  {
    id: "merawat-harmoni-dan-kepedulian-antarwarga-cgv10",
    slug: "merawat-harmoni-dan-kepedulian-antarwarga-cgv10",
    title: "Merawat Harmoni dan Kepedulian Antarwarga di Cipta Green Ville",
    category: "umum",
    categoryLabel: "Kerukunan & Refleksi",
    excerpt:
      "Refleksi singkat tentang bagaimana saling menyapa, menghormati ibadah tetangga, dan menjaga empati menjadi fondasi lingkungan yang rukun dan menenteramkan.",
    body: [
      "Lingkungan yang nyaman tidak hanya dibangun oleh jalan yang rapi dan gerbang yang aman, tetapi juga oleh suasana batin warganya yang saling menghormati. Di RT 010 / RW 021 Cipta Green Ville, keberagaman keyakinan justru menjadi ruang belajar bersama untuk menumbuhkan toleransi yang nyata dalam keseharian.",
      "Sikap sederhana seperti saling menyapa saat berpapasan, menjaga ketenangan ketika tetangga sedang melaksanakan ibadah atau pengajian keluarga, serta ikut mengabarkan kondisi warga yang sakit merupakan wujud iman yang hidup di tengah masyarakat. Kepedulian kecil semacam ini membuat setiap rumah merasa diterima dan dijaga.",
      "Melalui rubrik artikel kerohanian di Portal CGV10, Bidang Keagamaan mengajak seluruh warga untuk terus berbagi renungan, catatan kebaikan, dan hikmah kehidupan bertetangga. Semoga setiap tulisan yang hadir menjadi pengingat hangat bahwa kedamaian lingkungan berawal dari hati yang tulus peduli.",
    ].join("\n\n"),
    authorName: "Bidang Keagamaan RT 010",
    coverImageUrl: "",
    coverImageAlt: "",
    isFeatured: true,
    status: "published",
    publishedAt: "2026-12-11T08:00:00.000Z",
  },
];

export function defaultCategoryLabel(category: ArticleCategory): string {
  if (category === "islam") return "Artikel Islam";
  if (category === "kristen") return "Artikel Kristen";
  return "Kerukunan & Refleksi";
}

export function mapDbArticle(row: DbKerohanianArticleRow): KerohanianArticle {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    categoryLabel: row.category_label || defaultCategoryLabel(row.category),
    excerpt: row.excerpt,
    body: row.body,
    authorName: row.author_name || "Bidang Keagamaan RT 010",
    coverImageUrl: row.cover_image_url || undefined,
    coverImageAlt: row.cover_image_alt || undefined,
    isFeatured: row.is_featured,
    status: row.status,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

export function formatArticleDate(value: string | null | undefined): string {
  if (!value) return "Terbit";
  try {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "Terbit";
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(parsed);
  } catch {
    return "Terbit";
  }
}

export function getArticleReadTime(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 180))} menit baca`;
}

export function getArticleParagraphs(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export function slugifyKerohanian(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 64);
}
