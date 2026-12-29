import { getCategoryPageLabel } from "@/lib/navigation";
import { Metadata } from "next";
import { bylineFor, RESEARCH_BYLINE } from "@/lib/authorSlugs";
import { notFound, redirect, permanentRedirect } from "next/navigation";
import { createReadOnlyServerClient } from "@/lib/supabase/server";
import { CATEGORY_MAPPING } from "@/lib/navigation";
import ArticleContent from "./ArticleContent";
import { cache } from "react";
import { resolveArticleSlug } from "@/lib/articleSlugResolve";

interface ArticlePageProps {
  params: Promise<{
    categorySlug: string;
    articleSlug: string;
  }>;
}

export const revalidate = 120;
export const dynamicParams = true;
export async function generateStaticParams() { return []; }

// Fetch article data for both metadata and page rendering. Wrapped in React cache() so
// generateMetadata and the page share ONE Supabase query per render instead of two.
const getArticle = cache(async (articleSlug: string) => {
  const supabase = createReadOnlyServerClient();

  const { data: article, error } = await supabase
    .from("articles")
    .select("*")
    .eq("slug", articleSlug)
    .eq("is_published", true)
    .maybeSingle();

  // A database error must surface as a 5xx (the Worker turns it into a retryable 503), never as a
  // 404 + noindex for a real story: Search Console reported those as "Not found (404)" and
  // "Excluded by 'noindex' tag" for sitemap pages while the database was struggling (26 Nov 2026).
  if (error) throw error;
  if (!article) {
    return null;
  }

  // Internal editorial fields must not reach client components (they are
  // serialized into the RSC payload and would otherwise appear in the page HTML).
  const publicArticle = { ...article } as typeof article & {
    source_url?: unknown;
    story_key?: unknown;
  };
  delete publicArticle.source_url;
  delete publicArticle.story_key;
  return publicArticle;
});

// Developing-story updates (newest first). Failure here never blocks the article.
const getStoryUpdates = cache(async (articleId: string) => {
  const supabase = createReadOnlyServerClient();
  const { data, error } = await (supabase as any)
    .from("story_updates")
    .select("id, posted_at, summary, body_md, sources, kind")
    .eq("article_id", articleId)
    .order("posted_at", { ascending: false })
    .limit(50);
  return error ? [] : (data ?? []);
});

// Plain-text fallback description (first ~155 chars of the body) when an article has no
// seo_description/summary, so every article still gets a unique meta description.
function describe(article: any): string {
  const d = (article.seo_description || article.summary || "").trim();
  if (d) return d;
  const text = String(article.body || "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
  return text.length > 155 ? text.slice(0, 152).replace(/\s+\S*$/, "") + "…" : text || article.title;
}

const baseUrl = "https://www.statsgh.com";

const makeAbsoluteUrl = (url: string | null) => {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/")) return `${baseUrl}${url}`;
  return `${baseUrl}/${url}`;
};

// Generate metadata for SEO (server-side rendered)
export async function generateMetadata({
  params,
}: ArticlePageProps): Promise<Metadata> {
  const { articleSlug } = await params;
  const article = await getArticle(articleSlug);

  if (!article) {
    return {
      title: "Article not found | StatsGH",
      robots: { index: false, follow: true },
    };
  }

  const canonicalUrl = `${baseUrl}/${article.category_slug}/${article.slug}`;
  const heroAbs = makeAbsoluteUrl(article.hero_image_url);
  const absoluteImageUrl =
    (heroAbs && heroAbs === `${baseUrl}/og/article/${article.slug}` ? heroAbs + ogVersion(article.slug) : heroAbs) || `${baseUrl}/og/article/${encodeURIComponent(article.slug)}${ogVersion(article.slug)}`;
  const description = describe(article);
  // Author and section signals must match the visible byline and breadcrumb (research plan, 15 Nov 2026).
  const authorUrl = `${baseUrl}/authors/${bylineFor(article.author_name).slug}`;
  const sectionName = getCategoryPageLabel(article.category_slug);
  const keywords = article.tags?.join(", ") || "";

  return {
    title: `${article.title} | StatsGH`,
    description,
    keywords: keywords || undefined,
    alternates: { canonical: canonicalUrl, types: { "application/rss+xml": [{ url: "https://www.statsgh.com/feed.xml", title: "StatsGH" }] } },
    robots: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "article",
      title: article.title,
      description,
      url: canonicalUrl,
      siteName: "StatsGH",
      locale: "en_GH",
      images: [
        {
          url: absoluteImageUrl,
          width: 1200,
          height: 630,
          alt: article.title,
        },
      ],
      publishedTime: article.published_at || undefined,
      modifiedTime: article.content_updated_at || article.published_at || undefined,
      authors: [authorUrl],
      section: sectionName,
    },
    twitter: {
      card: "summary_large_image",
      site: "@StatsGH",
      creator: "@StatsGH",
      title: article.title,
      description,
      images: [{ url: absoluteImageUrl, alt: article.title }],
    },
    other: {
      "article:published_time": article.published_at || "",
      "article:modified_time": article.content_updated_at || article.published_at || "",
      "article:author": authorUrl,
      "article:section": sectionName,
      news_keywords: keywords,
      "original-source": canonicalUrl,
    },
  };
}

// JSON-LD structured data for Google News
// Cache-busting for OG cards whose old render is cached immutably at the edge (bare URL only).
const OG_VERSIONS: Record<string, string> = {
  "valco-rod-mill-starts-production-targets-1500-jobs-workforce-848-mw0vzpa8": "20261103", // stale "Source:" footer
};
const ogVersion = (slug: string) => (OG_VERSIONS[slug] ? `?v=${OG_VERSIONS[slug]}` : "");

const isResearch = (a: any) => a?.category_slug === "data-and-research" || ["research", "data"].includes(a?.section) || ["research", "data"].includes(a?.category_slug);

function generateJsonLd(article: any) {
  const articleUrl = `${baseUrl}/${article.category_slug}/${article.slug}`;
  // Per-article generated OG card (1200x630) is always available; hero image (if any) leads.
  const ogImage = `${baseUrl}/og/article/${article.slug}${ogVersion(article.slug)}`;
  const heroUrl = makeAbsoluteUrl(article.hero_image_url);
  // Google article rich results: images >=1200px wide in 16:9, 4:3 and 1:1.
  const images = [
    ...(heroUrl && heroUrl !== ogImage ? [{ "@type": "ImageObject", url: heroUrl }] : []),
    { "@type": "ImageObject", url: `${ogImage}/16x9`, width: 1200, height: 675 },
    { "@type": "ImageObject", url: `${ogImage}/4x3`, width: 1200, height: 900 },
    { "@type": "ImageObject", url: `${ogImage}/1x1`, width: 1200, height: 1200 },
  ];

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: describe(article),
    image: images,
    datePublished: article.published_at,
    dateModified: article.content_updated_at || article.published_at,
    author: bylineFor(article.author_name).org
      ? {
          "@type": "Organization",
          name: bylineFor(article.author_name).name,
          url: `https://www.statsgh.com/authors/${bylineFor(article.author_name).slug}`,
        }
      : {
          "@type": "Person",
          name: bylineFor(article.author_name).name,
          jobTitle: bylineFor(article.author_name).role,
          url: `https://www.statsgh.com/authors/${bylineFor(article.author_name).slug}`,
        },
    ...(isResearch(article) && bylineFor(article.author_name).slug !== RESEARCH_BYLINE.slug ? { editor: { "@type": "Person", name: "Zebrilla Najib", jobTitle: "Founder and Research Editor", url: "https://www.statsgh.com/authors/zebrilla-najib" } } : {}),
    publisher: {
      "@type": "NewsMediaOrganization",
      name: "StatsGH",
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/statsgh-logo.png`,
        width: 1254,
        height: 1254,
      },
      "@id": `${baseUrl}/#organization`,
      sameAs: ["https://x.com/StatsGH"],
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    url: articleUrl,
    isAccessibleForFree: true,
    inLanguage: "en-GH",
    keywords: article.tags?.join(", ") || undefined,
    articleSection: getCategoryPageLabel(article.category_slug),
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { categorySlug, articleSlug } = await params;

  // If a bare category slug slips through as an article, hand off to the category page.
  if (categorySlug in CATEGORY_MAPPING && !articleSlug) {
    redirect(`/${categorySlug}`);
  }

  const article = await getArticle(articleSlug);

  if (!article) {
    // Typo/hyphenation/missing-ID variants of the SAME story 301 to it; anything else 404s
    // as a real 404 page with noindex (no redirect to the section).
    const match = await resolveArticleSlug(articleSlug);
    if (match && match.slug !== articleSlug) permanentRedirect(`/${match.category_slug}/${match.slug}`);
    notFound();
  }

  // Canonicalize: if the category in the URL doesn't match the article's, redirect.
  if (article.category_slug !== categorySlug) {
    permanentRedirect(`/${article.category_slug}/${article.slug}`);
  }

  const jsonLd = generateJsonLd(article);
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "StatsGH", item: `${baseUrl}/` },
      { "@type": "ListItem", position: 2, name: getCategoryPageLabel(article.category_slug), item: `${baseUrl}/${article.category_slug}` },
      { "@type": "ListItem", position: 3, name: article.title, item: `${baseUrl}/${article.category_slug}/${article.slug}` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <ArticleContent article={article} updates={await getStoryUpdates(article.id)} />
    </>
  );
}
