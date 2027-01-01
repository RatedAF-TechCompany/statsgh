import type { Metadata } from "next";
import IntelligenceDashboard, { type AnalysisItem } from "@/views/IntelligenceDashboard";
import { createReadOnlyServerClient } from "@/lib/supabase/server";

const title = "StatsGH Intelligence — Ghana, in numbers";
const description =
  "The figures shaping Ghana’s economy, markets and public policy. Verified data on inflation, exchange rates, public procurement, food prices, building costs, healthcare, housing and listed companies.";

export const revalidate = 600;

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "https://www.statsgh.com/intelligence",
    types: { "application/rss+xml": [{ url: "https://www.statsgh.com/feed.xml", title: "StatsGH" }] },
  },
  openGraph: {
    type: "website",
    title,
    description,
    url: "https://www.statsgh.com/intelligence",
    siteName: "StatsGH",
    images: [{ url: "/social/statsgh-og-1200x630.png", width: 1200, height: 630, alt: title }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@StatsGH",
    title,
    description,
  },
};

function formatCategoryLabel(slug: string): string {
  const map: Record<string, string> = {
    "data-and-research": "DATA & RESEARCH",
    "public-finance": "PUBLIC FINANCE",
    "banking-and-finance": "BANKING & FINANCE",
    "macroeconomy": "MACROECONOMY",
    "markets": "MARKETS",
    "trade-and-industry": "TRADE & INDUSTRY",
    "regulation-and-policy": "REGULATION & POLICY",
    "energy-and-utilities": "ENERGY & UTILITIES",
    "labour-and-jobs": "LABOUR & JOBS",
    "agriculture": "AGRICULTURE",
    "business": "BUSINESS",
    "economy": "ECONOMY",
  };
  return map[slug] || slug.replace(/-/g, " ").toUpperCase();
}

async function fetchLatestAnalysis(): Promise<AnalysisItem[]> {
  try {
    const sb = createReadOnlyServerClient();
    const { data, error } = await sb
      .from("articles")
      .select("id, title, slug, category_slug, summary, published_at, author_name")
      .eq("is_published", true)
      .in("category_slug", [
        "data-and-research",
        "public-finance",
        "banking-and-finance",
        "macroeconomy",
        "markets",
        "trade-and-industry",
        "labour-and-jobs",
      ])
      .order("published_at", { ascending: false })
      .limit(4);
    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      title: row.title,
      href: `/${row.category_slug}/${row.slug}`,
      kicker: formatCategoryLabel(row.category_slug),
      summary: row.summary || "",
      publishedAt: row.published_at || "",
      authorName: row.author_name || "Zebrilla Najib",
    }));
  } catch {
    return [];
  }
}

export default async function IntelligencePage() {
  const latestAnalysis = await fetchLatestAnalysis();
  return <IntelligenceDashboard latestAnalysis={latestAnalysis} />;
}
