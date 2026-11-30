import { buildGseHeatmap, isTradingHours } from "@/lib/gseHeatmap";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// JSON for the GSE heat map. worker-entry.ts keeps an edge copy (60s in trading hours, 5 min otherwise) and serves the
// last good copy if a rebuild fails, so the live feed is hit at most about once a minute however many readers poll.
export async function GET() {
  try {
    const data = await buildGseHeatmap();
    return Response.json(data, { headers: { "Cache-Control": `public, max-age=${isTradingHours() ? 30 : 120}` } });
  } catch (e) {
    console.error("gse-heatmap build failed", e);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
