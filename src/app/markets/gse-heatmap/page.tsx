export const revalidate = 60;
import type { Metadata } from "next";
import { pageMeta } from "@/lib/pageMeta";
import GseHeatmapPage from "@/views/GseHeatmapPage";
import { buildGseHeatmap } from "@/lib/gseHeatmap";
import type { HeatPayload } from "@/lib/gseHeatmapTypes";

export const metadata: Metadata = pageMeta(
  "/markets/gse-heatmap",
  "GSE heat map: live Ghana Stock Exchange market map",
  "Interactive Ghana Stock Exchange heat map. Every listed stock sized by market cap and coloured by its 1-day, 1-week, 1-month or year-to-date move, with the GSE Composite Index, gainers and losers.",
);

export default async function Page() {
  let initial: HeatPayload | null = null;
  try { initial = await buildGseHeatmap(new Date(), { live: false }); } catch (e) { console.error("gse-heatmap prefetch failed", e); }
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "GSE heat map: live Ghana Stock Exchange market map",
    url: "https://www.statsgh.com/markets/gse-heatmap",
    isPartOf: { "@id": "https://www.statsgh.com/#website" },
    about: { "@type": "Organization", name: "Ghana Stock Exchange" },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <GseHeatmapPage initial={initial} />
    </>
  );
}
