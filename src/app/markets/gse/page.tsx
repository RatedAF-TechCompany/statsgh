export const revalidate = 600; // cached listing page: revalidate at most every 10 minutes
import type { Metadata } from "next";
import { pageMeta } from "@/lib/pageMeta";
import GseDashboard from "@/views/GseDashboard";
import { Prefetched, JsonLd } from "@/components/ssr/Prefetched";
import { gseSummary } from "@/lib/indicatorSummaries";
import { fetchGseDashboard, fetchGseStories } from "@/lib/gseDashboard";

const FALLBACK = ["Ghana Stock Exchange today: GSE-CI, share prices, gainers and losers", "End-of-day Ghana Stock Exchange dashboard: Composite and Financial indices, market capitalisation, breadth, every share price with year-to-date change, the cedi and Treasury bill rates."] as const;
export async function generateMetadata(): Promise<Metadata> {
  const s = await gseSummary();
  return pageMeta("/markets/gse", s?.title ?? FALLBACK[0], s?.description ?? FALLBACK[1]);
}
export default async function Page() {
  const s = await gseSummary();
  return (
    <Prefetched queries={[
      { queryKey: ["gse-dashboard"], queryFn: fetchGseDashboard },
      { queryKey: ["gse-stories"], queryFn: fetchGseStories },
    ]}>
      {s?.jsonLd && <JsonLd data={s.jsonLd} />}
      <GseDashboard lead={s?.lead} />
    </Prefetched>
  );
}
