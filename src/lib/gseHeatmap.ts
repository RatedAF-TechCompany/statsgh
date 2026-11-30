// Server-side builder for the GSE market heat map payload (/api/gse-heatmap).
// Prices: during GSE trading hours the free live feed (dev.kwayisi.org /live, no key); otherwise, and whenever the
// feed fails or only repeats the last stored session, the official end-of-day rows in public.gse_daily_prices
// (written by the gse-scrape edge function). Changes are always measured against the official previous close.
// Market cap = price x verified shares outstanding (src/lib/gseReference.ts). Nothing is estimated: a missing input
// gives null, and the page shows "n/a". Edge caching of the JSON is done in worker-entry.ts.
import { createReadOnlyServerClient } from "@/lib/supabase/server";
import { GSE_INFO, GSE_SHARES, YEAR_START, YEAR_START_DATE, GSE_CI_YEAR_START } from "@/lib/gseReference";
import type { HeatPayload, HeatStock, HeatPeriod } from "@/lib/gseHeatmapTypes";

const LIVE_URL = "https://dev.kwayisi.org/apis/gse/live";
const UA = "Mozilla/5.0 (compatible; StatsGH-DataBot/1.0; +https://www.statsgh.com/about)";
const OPEN_MIN = 10 * 60, CLOSE_MIN = 15 * 60; // GSE session, GMT (Ghana keeps GMT all year)

type LiveRow = { name: string; price: number; change: number; volume: number };
type DbRow = { trade_date: string; symbol: string; name: string | null; sector: string | null; close: number; previous_close: number | null; volume: number | null };

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const isWeekday = (d: Date) => d.getUTCDay() >= 1 && d.getUTCDay() <= 5;
const minutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();
export const isTradingHours = (d = new Date()) => isWeekday(d) && minutes(d) >= OPEN_MIN && minutes(d) < CLOSE_MIN;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The session the live feed describes: today once the market has opened on a weekday, else the previous weekday. */
function liveSessionDate(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (isWeekday(now) && minutes(now) >= OPEN_MIN) return ymd(d);
  do d.setUTCDate(d.getUTCDate() - 1); while (!isWeekday(d));
  return ymd(d);
}

// The free feed sits behind several servers and some requests hang while others answer in well under a second, so
// fire six staggered requests (3.5 s timeout each; on 30 Nov roughly 1 in 5 single requests answered) and take the first good answer.
async function fetchLiveOnce(signal: AbortSignal): Promise<LiveRow[]> {
  const r = await fetch(LIVE_URL, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal });
  if (!r.ok) throw new Error(`live HTTP ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error("live: not an array");
  const rows = j.filter((x: any) => x && typeof x.name === "string" && typeof x.price === "number" && isFinite(x.price) && x.price > 0)
    .map((x: any) => ({ name: String(x.name).replace(/\*/g, "").trim().toUpperCase(), price: Number(x.price), change: Number(x.change) || 0, volume: Number(x.volume) || 0 }));
  if (rows.length < 15) throw new Error("live: truncated"); // a short answer is treated as a failure
  return rows;
}
function parseLive(j: unknown): LiveRow[] {
  if (!Array.isArray(j)) throw new Error("live: not an array");
  const rows = j.filter((x: any) => x && typeof x.name === "string" && typeof x.price === "number" && isFinite(x.price) && x.price > 0)
    .map((x: any) => ({ name: String(x.name).replace(/\*/g, "").trim().toUpperCase(), price: Number(x.price), change: Number(x.change) || 0, volume: Number(x.volume) || 0 }));
  if (rows.length < 15) throw new Error("live: truncated");
  return rows;
}

// Preferred path: the statsgh-gse-feed helper Worker over the GSE_FEED Service Binding (this Worker's
// global_fetch_strictly_public flag makes direct requests to the feed time out). A copy older than 15 minutes is ignored.
async function fetchViaBinding(): Promise<LiveRow[] | null | undefined> {
  let svc: { fetch: (r: Request) => Promise<Response> } | undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    svc = (getCloudflareContext().env as any)?.GSE_FEED;
  } catch { return undefined; }
  if (!svc) return undefined;
  try {
    const r = await svc.fetch(new Request("https://gse-feed/live"));
    if (!r.ok) return null;
    const at = Number(r.headers.get("x-feed-fetched-at") || 0);
    if (!at || Date.now() - at > 15 * 60_000) return null;
    return parseLive(await r.json());
  } catch { return null; }
}

async function fetchLive(): Promise<LiveRow[] | null> {
  const viaBinding = await fetchViaBinding();
  if (viaBinding !== undefined) return viaBinding;
  const ctl = new AbortController();
  const attempt = (delay: number) => new Promise<LiveRow[]>((resolve, reject) => {
    const t = setTimeout(() => {
      fetchLiveOnce(AbortSignal.any ? AbortSignal.any([ctl.signal, AbortSignal.timeout(3500)]) : AbortSignal.timeout(3500)).then(resolve, reject);
    }, delay);
    ctl.signal.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); });
  });
  try {
    const rows = await Promise.any([0, 200, 400, 700, 1000, 1400].map(attempt));
    return rows;
  } catch {
    return null;
  } finally {
    ctl.abort();
  }
}

async function fetchDb(sinceDay: string) {
  const sb = createReadOnlyServerClient();
  const rows: DbRow[] = [];
  for (let off = 0; off < 6000; off += 1000) {
    const { data, error } = await sb.from("gse_daily_prices")
      .select("trade_date, symbol, name, sector, close, previous_close, volume")
      .gte("trade_date", sinceDay).order("trade_date", { ascending: false }).order("symbol").range(off, off + 999);
    if (error) throw error;
    rows.push(...((data || []) as any[]).map((r) => ({ ...r, close: Number(r.close), previous_close: r.previous_close == null ? null : Number(r.previous_close), volume: r.volume == null ? null : Number(r.volume) })));
    if (!data || data.length < 1000) break;
  }
  const { data: idx } = await sb.from("gse_index_daily").select("trade_date, gse_ci").not("gse_ci", "is", null).order("trade_date", { ascending: false }).limit(2);
  return { rows, idx: ((idx || []) as any[]).map((r) => ({ trade_date: String(r.trade_date), gse_ci: Number(r.gse_ci) })) };
}

/** opts.live=false skips the live feed (used for the server-rendered first paint; the browser then fetches /api/gse-heatmap). */
export async function buildGseHeatmap(now = new Date(), opts: { live?: boolean } = {}): Promise<HeatPayload> {
  const since = new Date(now.getTime() - 50 * 864e5);
  const wantLive = opts.live !== false;
  const [live, db] = await Promise.all([wantLive ? fetchLive() : Promise.resolve<LiveRow[] | null>(null), fetchDb(ymd(since))]);

  const byDate = new Map<string, Map<string, DbRow>>();
  for (const r of db.rows) {
    const day = String(r.trade_date);
    if (!byDate.has(day)) byDate.set(day, new Map());
    byDate.get(day)!.set(r.symbol.replace(/\*/g, "").toUpperCase(), r);
  }
  const dates = [...byDate.keys()].sort().reverse();
  const lastDay = dates[0] ?? null;
  const last = lastDay ? byDate.get(lastDay)! : new Map<string, DbRow>();

  // Use the live feed only when it describes a newer session than the newest stored close and is not just the
  // stored session repeated (holidays, or the feed lagging); otherwise show the official close.
  const liveDay = liveSessionDate(now);
  let useLive = false;
  if (live && (!lastDay || liveDay > lastDay)) {
    const traded = live.filter((x) => x.volume > 0 || (last.get(x.name)?.volume ?? 0) > 0);
    const same = traded.filter((x) => last.get(x.name)?.volume === x.volume && last.get(x.name)?.close === x.price).length;
    useLive = !traded.length ? false : same / traded.length < 0.9;
    if (!traded.length && isTradingHours(now)) useLive = true; // early session, nothing traded yet: live prices = previous close
  }
  const sessionDate = useLive ? liveDay : (lastDay ?? liveDay);

  const baselineDay = (target: string) => dates.find((d) => d <= target && d < sessionDate) ?? null;
  const sd = new Date(`${sessionDate}T12:00:00Z`);
  const wk = new Date(sd); wk.setUTCDate(wk.getUTCDate() - 7);
  const mo = new Date(sd); mo.setUTCMonth(mo.getUTCMonth() - 1);
  const oldest = dates[dates.length - 1];
  const w1Day = oldest && ymd(wk) >= oldest ? baselineDay(ymd(wk)) : null;
  const m1Day = oldest && ymd(mo) >= oldest ? baselineDay(ymd(mo)) : null;

  const liveMap = new Map((live || []).map((x) => [x.name, x]));
  const symbols = new Set<string>([...last.keys(), ...(useLive ? liveMap.keys() : [])]);
  const pct = (p: number | null, b: number | null | undefined) => (p != null && b != null && b > 0 ? r2(((p - b) / b) * 100) : null);

  const stocks: HeatStock[] = [];
  for (const sym of [...symbols].sort()) {
    const row = last.get(sym);
    const lv = useLive ? liveMap.get(sym) : undefined;
    const info = GSE_INFO[sym];
    const price = useLive ? (lv?.price ?? null) : (row?.close ?? null);
    // Official previous close: during a live session that is the newest stored close; on a stored day, its previous_close.
    const prevClose = useLive ? (row?.close ?? (lv ? r2(lv.price - lv.change) : null)) : (row?.previous_close ?? null);
    const shares = GSE_SHARES[sym]?.shares ?? null;
    const perf: Record<HeatPeriod, number | null> = {
      d1: pct(price, prevClose),
      w1: w1Day ? pct(price, byDate.get(w1Day)?.get(sym)?.close) : null,
      m1: m1Day ? pct(price, byDate.get(m1Day)?.get(sym)?.close) : null,
      ytd: pct(price, YEAR_START[sym]),
    };
    stocks.push({
      symbol: sym,
      name: info?.name ?? row?.name ?? sym,
      sector: info?.sector ?? "Other",
      price,
      prevClose,
      change: price != null && prevClose != null ? r2(price - prevClose) : null,
      volume: useLive ? (lv?.volume ?? null) : (row?.volume ?? null),
      shares,
      marketCap: price != null && shares != null ? Math.round(price * shares) : null,
      perf,
    });
  }

  const [i0, i1] = db.idx;
  const index = i0 ? {
    level: i0.gse_ci, date: i0.trade_date,
    change: i1 ? r2(i0.gse_ci - i1.gse_ci) : null,
    changePct: i1 ? r2(((i0.gse_ci - i1.gse_ci) / i1.gse_ci) * 100) : null,
    ytdPct: r2(((i0.gse_ci - GSE_CI_YEAR_START) / GSE_CI_YEAR_START) * 100),
  } : null;

  const open = isTradingHours(now) && useLive;
  return {
    generatedAt: now.toISOString(),
    market: { open, label: open ? "Market open" : !wantLive && isTradingHours(now) ? "Checking live prices" : "Market closed", sessionDate, mode: useLive ? "live" : "close", pollSeconds: isTradingHours(now) ? 60 : 600 },
    feed: !wantLive ? "skipped" : !live ? "failed" : useLive ? "used" : "not-newer",
    index,
    baselines: { d1: sessionDate, w1: w1Day, m1: m1Day, ytd: YEAR_START_DATE },
    stocks,
  };
}
