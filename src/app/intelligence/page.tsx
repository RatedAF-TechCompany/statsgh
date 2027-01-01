import type { Metadata } from "next";
import IntelligenceDashboard from "@/views/IntelligenceDashboard";

const title = "StatsGH Intelligence — Ghana interactive data dashboard";
const description =
  "Explore Ghana's economic, GHANEPS procurement, 44-market food price, GSS building cost, NHIS healthcare, housing and GSE company datasets in one interactive Statista-grade terminal.";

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

export default function IntelligencePage() {
  return <IntelligenceDashboard />;
}
