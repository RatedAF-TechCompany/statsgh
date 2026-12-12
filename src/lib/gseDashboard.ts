// GSE markets dashboard data (12 Dec 2026). One read-only RPC (public.gse_dashboard) returns the
// latest Ghana Stock Exchange session, 30-session sparklines, breadth, index levels, Bank of Ghana FX
// and T-bill rates, so /markets/gse needs a single request. Every figure is a stored official value;
// derived numbers (week, year-to-date, 52-week) are simple arithmetic on those values.
import { supabase } from "@/integrations/supabase/client";

export type DashStock = {
  symbol: string; name: string; sector: string | null; slug: string | null;
  close: number; prev: number | null; change: number | null; pct: number | null;
  volume: number | null; value: number | null; traded: boolean;
  wk_close: number | null; ys_close: number | null; y1_close: number | null;
  hi52: number | null; lo52: number | null; gse_year_high: number | null; gse_year_low: number | null;
  avg_value_30: number | null; spark: number[] | null;
};
export type DashSession = { date: string; value: number; volume: number; rose: number; fell: number; unchanged: number; no_trades: number };
export type DashIndexRow = { trade_date: string; gse_ci: number | null; gse_fsi: number | null; market_cap_m: number | null; volume: number | null; source_url: string };
export type DashFx = { series: { date: string; mid: number }[]; year_start: { date: string; mid: number } | null; first: { date: string; mid: number } | null };
export type DashTbill = { issue_date: string; tender_no: string | null; tenor: number; rate: number; discount: number | null };
export type GseDashboard = {
  trade_date: string | null; prev_date: string | null; week_date: string | null; year_start_date: string | null; year_ago_date: string | null;
  stocks: DashStock[]; sessions: DashSession[];
  index: { latest: DashIndexRow | null; prev: DashIndexRow | null; week: DashIndexRow | null; year_start: DashIndexRow | null; series: { date: string; ci: number | null; fsi: number | null; cap_m: number | null }[] | null };
  fx: Partial<Record<"USDGHS" | "GBPGHS" | "EURGHS", DashFx>>;
  tbills: DashTbill[];
  generated_at: string;
};

const n = (v: unknown) => (v == null ? null : Number(v));

export async function fetchGseDashboard(): Promise<GseDashboard> {
  const { data, error } = await (supabase as any).rpc("gse_dashboard");
  if (error) throw error;
  const d = data as GseDashboard;
  d.stocks = (d.stocks || []).map((s: any) => ({
    ...s, close: Number(s.close), prev: n(s.prev), change: n(s.change), pct: n(s.pct), volume: n(s.volume), value: n(s.value),
    wk_close: n(s.wk_close), ys_close: n(s.ys_close), y1_close: n(s.y1_close), hi52: n(s.hi52), lo52: n(s.lo52),
    gse_year_high: n(s.gse_year_high), gse_year_low: n(s.gse_year_low), avg_value_30: n(s.avg_value_30),
    spark: (s.spark || []).map(Number),
  }));
  return d;
}

/** [date, close, volume, value_traded, change_percent], oldest first. Full stored history (from Jan 2024). */
export type HistRow = { date: string; close: number; volume: number | null; value: number | null; pct: number | null };
export async function fetchStockHistory(symbol: string): Promise<HistRow[]> {
  const { data, error } = await (supabase as any).rpc("gse_stock_history", { p_symbol: symbol });
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({ date: r[0], close: Number(r[1]), volume: n(r[2]), value: n(r[3]), pct: n(r[4]) }));
}

export type StoryLink = { id: string; title: string; slug: string; category_slug: string; published_at: string | null };
/** Latest published StatsGH stories about the stock exchange (headline match). */
export async function fetchGseStories(): Promise<StoryLink[]> {
  const { data } = await (supabase as any).from("articles").select("id, title, slug, category_slug, published_at")
    .eq("is_published", true).or("title.ilike.%GSE%,title.ilike.%Stock Exchange%,title.ilike.%GSE-CI%")
    .order("published_at", { ascending: false }).limit(6);
  return (data || []) as StoryLink[];
}

// ---------- arithmetic and formatting (GHS, never the cedi sign; British English) ----------
export const chg = (now: number | null | undefined, then: number | null | undefined) =>
  now == null || then == null || then === 0 ? null : ((now - then) / then) * 100;
/** Cedi move against a currency, as BoG reports it: positive = cedi gained, negative = cedi lost. */
export const cediMove = (rateNow: number | null | undefined, rateThen: number | null | undefined) =>
  rateNow == null || rateThen == null || rateNow === 0 ? null : (rateThen / rateNow - 1) * 100;
export const fmtPct = (v: number | null | undefined, dp = 2) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(dp) + "%");
export const fmtNum = (v: number | null | undefined, dp = 2) => (v == null ? "—" : v.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp }));
export const fmtInt = (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("en-GB"));
export const fmtSigned = (v: number | null | undefined, dp = 2) => {
  if (v == null) return "—";
  const r = Number(v.toFixed(dp)); // so -0.0046 shows as 0.00, not −0.00
  return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp });
};
/** Compact money: GHS 20.08m, GHS 253.04bn. */
export const fmtMoney = (v: number | null | undefined, cur = "GHS") => {
  if (v == null) return "—";
  const a = Math.abs(v);
  const s = a >= 1e9 ? (a / 1e9).toFixed(2) + "bn" : a >= 1e6 ? (a / 1e6).toFixed(2) + "m" : a >= 1e3 ? (a / 1e3).toFixed(1) + "k" : a.toFixed(0);
  return (v < 0 ? "−" : "") + cur + " " + s;
};
export const tone = (v: number | null | undefined) => (v == null || v === 0 ? "text-[#5B5B5B]" : v > 0 ? "text-[#1B7A3D]" : "text-[#B30E08]");
export const arrow = (v: number | null | undefined) => (v == null || v === 0 ? "" : v > 0 ? "▲" : "▼");

/** Thin trade: traded, but under 5,000 shares or under GHS 20,000 in value. */
export const isThin = (s: DashStock) => s.traded && ((s.volume ?? 0) < 5000 || (s.value ?? 0) < 20000);
export const atHigh = (s: DashStock) => s.traded && s.hi52 != null && s.close >= s.hi52;
export const atLow = (s: DashStock) => s.traded && s.lo52 != null && s.close <= s.lo52;
export const ytd = (s: DashStock) => chg(s.close, s.ys_close);

export const fmtLongDay = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const fmtShortDay = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
