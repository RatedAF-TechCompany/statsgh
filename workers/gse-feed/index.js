// statsgh-gse-feed: tiny helper Worker that reads the free GSE live feed (dev.kwayisi.org /live) for the statsgh Worker
// over a Service Binding. It exists because the main Worker runs with global_fetch_strictly_public, and with that flag
// requests to this feed almost always time out (tested 30 Nov 2026); without it they answer. No secrets, no storage
// beyond the edge cache. Returns the feed JSON with x-feed-fetched-at (ms) so callers can reject an old copy.
const FEED = "https://dev.kwayisi.org/apis/gse/live";
const UA = "Mozilla/5.0 (compatible; StatsGH-DataBot/1.0; +https://www.statsgh.com/about)";
const KEY = "https://statsgh-gse-feed.internal/live-v1";

async function once(signal) {
  const r = await fetch(FEED, { headers: { "User-Agent": UA, Accept: "application/json" }, signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = await r.text();
  const j = JSON.parse(text);
  if (!Array.isArray(j) || j.length < 15) throw new Error("short");
  return text;
}

async function fresh() {
  const ctl = new AbortController();
  const attempt = (d) => new Promise((res, rej) => {
    const t = setTimeout(() => once(AbortSignal.any([ctl.signal, AbortSignal.timeout(3500)])).then(res, rej), d);
    ctl.signal.addEventListener("abort", () => { clearTimeout(t); rej(new Error("aborted")); });
  });
  try { return await Promise.any([0, 200, 400, 700, 1000, 1400].map(attempt)); } catch { return null; } finally { ctl.abort(); }
}

export default {
  async fetch(request, env, ctx) {
    const cache = caches.default;
    const text = await fresh();
    if (text) {
      const now = String(Date.now());
      const res = new Response(text, { headers: { "Content-Type": "application/json", "x-feed-fetched-at": now, "Cache-Control": "public, max-age=86400" } });
      ctx.waitUntil(cache.put(KEY, res.clone()));
      return res;
    }
    const hit = await cache.match(KEY);
    if (hit) return new Response(hit.body, hit);
    return new Response(JSON.stringify({ error: "feed unavailable" }), { status: 502, headers: { "Content-Type": "application/json" } });
  },
};
