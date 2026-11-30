// Client-safe types and helpers for the GSE market heat map (/markets/gse-heatmap and the homepage module).
export type HeatPeriod = "d1" | "w1" | "m1" | "ytd";
export const PERIODS: { key: HeatPeriod; label: string; long: string }[] = [
  { key: "d1", label: "1D", long: "1-day" },
  { key: "w1", label: "1W", long: "1-week" },
  { key: "m1", label: "1M", long: "1-month" },
  { key: "ytd", label: "YTD", long: "year-to-date" },
];

export type HeatStock = {
  symbol: string;
  name: string;
  sector: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  volume: number | null;
  shares: number | null;
  marketCap: number | null;
  perf: Record<HeatPeriod, number | null>;
};

export type HeatIndex = { level: number; change: number | null; changePct: number | null; date: string; ytdPct: number | null };

export type HeatPayload = {
  generatedAt: string; // ISO, UTC
  market: { open: boolean; label: string; sessionDate: string; mode: "live" | "close"; pollSeconds: number };
  index: HeatIndex | null;
  feed?: "used" | "failed" | "not-newer" | "skipped"; // diagnostics only, never shown
  baselines: Record<HeatPeriod, string | null>; // trade date each period is measured from (null = not available)
  stocks: HeatStock[];
};

/** Diverging scale like the classic market map: red (loss) -> dark grey (flat) -> green (gain). */
const STOPS: [number, [number, number, number]][] = [
  [-1, [246, 53, 56]], [-0.66, [191, 64, 69]], [-0.33, [139, 68, 78]], [0, [65, 69, 84]],
  [0.33, [53, 118, 78]], [0.66, [47, 158, 79]], [1, [48, 204, 90]],
];
export const SCALE: Record<HeatPeriod, number> = { d1: 3, w1: 6, m1: 10, ytd: 50 };

export function heatColor(pct: number | null | undefined, period: HeatPeriod): string {
  if (pct == null || !isFinite(pct)) return "rgb(44,47,56)";
  const t = Math.max(-1, Math.min(1, pct / SCALE[period]));
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i];
    if (t <= b) {
      const [a, ca] = STOPS[i - 1];
      const f = (t - a) / (b - a);
      const c = ca.map((v, k) => Math.round(v + (cb[k] - v) * f));
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  return "rgb(48,204,90)";
}

export const fmtPct = (v: number | null | undefined, dp = 2) => (v == null || !isFinite(v) ? "n/a" : `${v > 0 ? "+" : ""}${v.toFixed(dp)}%`);
export const fmtGhs = (v: number | null | undefined) =>
  v == null ? "n/a" : `GH₵${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtInt = (v: number | null | undefined) => (v == null ? "n/a" : v.toLocaleString("en-GB"));
export function fmtCap(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return "n/a";
  if (v >= 1e9) return `GH₵${(v / 1e9).toLocaleString("en-GB", { maximumFractionDigits: 2 })}bn`;
  if (v >= 1e6) return `GH₵${(v / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })}m`;
  return `GH₵${v.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
}
/** "30 Nov 2026, 14:05 GMT" from an ISO timestamp (Ghana keeps GMT all year). */
export function fmtGmt(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return `${date}, ${time} GMT`;
}
export function fmtDate(day: string | null | undefined): string {
  if (!day) return "";
  const d = new Date(`${day}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
