"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { squarify, type Rect } from "@/lib/treemap";
import {
  PERIODS, SCALE, heatColor, fmtPct, fmtGhs, fmtInt, fmtCap, fmtGmt, fmtDate,
  type HeatPayload, type HeatPeriod, type HeatStock,
} from "@/lib/gseHeatmapTypes";

async function fetchHeatmap(): Promise<HeatPayload> {
  const r = await fetch("/api/gse-heatmap", { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (!j || !Array.isArray(j.stocks)) throw new Error("bad payload");
  return j as HeatPayload;
}

export function useGseHeatmap(initial?: HeatPayload | null) {
  return useQuery({
    queryKey: ["gse-heatmap"],
    queryFn: fetchHeatmap,
    initialData: initial ?? undefined,
    initialDataUpdatedAt: 0, // server copy is the official close only: always fetch the live JSON on mount
    staleTime: 30_000,
    refetchInterval: (q) => ((q.state.data as HeatPayload | undefined)?.market.pollSeconds ?? 60) * 1000,
    refetchOnWindowFocus: true,
    retry: 2,
  });
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => setW(Math.floor(el.getBoundingClientRect().width));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

type Tile = Rect & { s: HeatStock };
type Group = Rect & { sector: string; header: boolean; tiles: Tile[] };
const GAP = 1;
const HEADER = 15;

function layout(stocks: HeatStock[], width: number, height: number): Group[] {
  const sized = stocks.filter((s) => s.marketCap != null && s.marketCap > 0 && s.price != null);
  const bySector = new Map<string, HeatStock[]>();
  sized.forEach((s) => bySector.set(s.sector, [...(bySector.get(s.sector) || []), s]));
  const sectors = [...bySector.entries()].map(([sector, list]) => ({ sector, list, cap: list.reduce((a, s) => a + (s.marketCap || 0), 0) }));
  return squarify(sectors, (g) => g.cap, { x: 0, y: 0, w: width, h: height }).map((g) => {
    const header = g.h > 44 && g.w > 46;
    const inner = { x: g.x + GAP, y: g.y + (header ? HEADER : GAP), w: g.w - GAP * 2, h: g.h - (header ? HEADER + GAP : GAP * 2) };
    const tiles = squarify(g.item.list, (s) => s.marketCap || 0, inner).map((t) => ({ x: t.x, y: t.y, w: t.w, h: t.h, s: t.item }));
    return { x: g.x, y: g.y, w: g.w, h: g.h, sector: g.item.sector, header, tiles };
  });
}

function TileText({ t, pct, compact }: { t: Tile; pct: number | null; compact?: boolean }) {
  const w = t.w - GAP, h = t.h - GAP;
  const sym = t.s.symbol;
  const f = Math.min((w - 4) / (sym.length * 0.64 + 0.2), h / 2.3, compact ? 22 : 36);
  if (f < 6.5) return null;
  const pf = Math.max(Math.min(f * 0.58, 18), 7);
  const showPct = h > f * 1.15 + pf * 1.2 + 2 && w > pf * 3.2;
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center overflow-hidden text-center leading-none text-white" style={{ textShadow: "0 1px 1px rgba(0,0,0,.35)" }}>
      <span className="font-ui font-bold tracking-tight" style={{ fontSize: f }}>{sym}</span>
      {showPct && <span className="font-ui font-medium mt-[2px] opacity-95" style={{ fontSize: pf }}>{fmtPct(pct)}</span>}
    </div>
  );
}

function Tooltip({ s, period, x, y, onClose, touch }: { s: HeatStock; period: HeatPeriod; x: number; y: number; onClose: () => void; touch: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x + 14, top: y + 14 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = x + 14, top = y + 14;
    if (left + width > vw - 8) left = Math.max(8, x - width - 14);
    if (top + height > vh - 8) top = Math.max(8, y - height - 14);
    setPos({ left, top });
  }, [x, y, s.symbol]);
  const p = PERIODS.find((q) => q.key === period)!;
  return (
    <div ref={ref} role="tooltip" className="fixed z-50 w-[260px] border border-[#3a3d48] bg-[#14161c] text-white shadow-2xl font-ui" style={{ left: pos.left, top: pos.top, pointerEvents: touch ? "auto" : "none" }}>
      <div className="flex items-start justify-between gap-2 px-3 py-2" style={{ background: heatColor(s.perf[period], period) }}>
        <div className="min-w-0">
          <div className="text-[18px] font-bold leading-tight">{s.symbol}</div>
          <div className="truncate text-[12px] opacity-90">{s.name}</div>
        </div>
        <div className="text-right">
          <div className="text-[16px] font-bold leading-tight">{fmtPct(s.perf[period])}</div>
          <div className="text-[10px] uppercase opacity-90">{p.long}</div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 px-3 py-2 text-[12px]">
        <dt className="text-[#9aa0ad]">Price</dt><dd className="text-right font-semibold">{s.price == null ? "No price" : fmtGhs(s.price)}</dd>
        <dt className="text-[#9aa0ad]">Change (1D)</dt><dd className="text-right">{s.change == null ? "n/a" : `${s.change > 0 ? "+" : ""}${s.change.toFixed(2)}`} <span className="text-[#9aa0ad]">({fmtPct(s.perf.d1)})</span></dd>
        <dt className="text-[#9aa0ad]">Volume</dt><dd className="text-right">{fmtInt(s.volume)}</dd>
        <dt className="text-[#9aa0ad]">Market cap</dt><dd className="text-right">{fmtCap(s.marketCap)}</dd>
        <dt className="text-[#9aa0ad]">1 week</dt><dd className="text-right">{fmtPct(s.perf.w1)}</dd>
        <dt className="text-[#9aa0ad]">1 month</dt><dd className="text-right">{fmtPct(s.perf.m1)}</dd>
        <dt className="text-[#9aa0ad]">Year to date</dt><dd className="text-right">{fmtPct(s.perf.ytd)}</dd>
        <dt className="text-[#9aa0ad]">Sector</dt><dd className="truncate text-right">{s.sector}</dd>
      </dl>
      {touch && (
        <div className="flex items-center justify-between border-t border-[#2a2d36] px-3 py-2 text-[12px]">
          <Link to={`/markets/gse/${s.symbol}`} className="font-semibold text-[#6fd38b] underline">Price history</Link>
          <button type="button" onClick={onClose} className="text-[#9aa0ad]" aria-label="Close">Close ✕</button>
        </div>
      )}
    </div>
  );
}

export function HeatmapCanvas({ stocks, period, height, compact, linkTo }: { stocks: HeatStock[]; period: HeatPeriod; height: number; compact?: boolean; linkTo?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const groups = useMemo(() => (width > 0 ? layout(stocks, width, height) : []), [stocks, width, height]);
  const [tip, setTip] = useState<{ s: HeatStock; x: number; y: number; touch: boolean } | null>(null);
  const touchRef = useRef(false);

  useEffect(() => {
    if (!tip?.touch) return;
    const close = (e: Event) => { if (!(e.target as HTMLElement)?.closest?.("[role=tooltip],[data-tile]")) setTip(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setTip(null); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", () => setTip(null), { once: true, passive: true });
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [tip?.touch]);

  return (
    <div ref={ref} className="relative w-full select-none bg-[#262931]" style={{ height }} onMouseLeave={() => !touchRef.current && setTip(null)}>
      {groups.map((g) => (
        <div key={g.sector} className="absolute" style={{ left: g.x, top: g.y, width: g.w, height: g.h, boxShadow: "inset 0 0 0 1px #15171c" }}>
          {g.header && (
            <div className="absolute left-0 right-0 top-0 truncate px-1.5 font-ui text-[10px] font-semibold uppercase tracking-wide text-[#c9ccd4]" style={{ height: HEADER, lineHeight: `${HEADER}px` }}>
              {g.sector}
            </div>
          )}
        </div>
      ))}
      {groups.flatMap((g) => g.tiles).map((t) => {
        const pct = t.s.perf[period];
        const label = `${t.s.symbol}, ${t.s.name}: ${fmtPct(pct)} ${PERIODS.find((q) => q.key === period)!.long}, price ${fmtGhs(t.s.price)}`;
        const style = { left: t.x, top: t.y, width: Math.max(0, t.w - GAP), height: Math.max(0, t.h - GAP), background: heatColor(pct, period) };
        const common = {
          "data-tile": t.s.symbol,
          className: "absolute block outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white",
          style,
          "aria-label": label,
          onPointerDown: (e: React.PointerEvent) => { touchRef.current = e.pointerType !== "mouse"; },
          onMouseMove: (e: React.MouseEvent) => { if (!touchRef.current) setTip({ s: t.s, x: e.clientX, y: e.clientY, touch: false }); },
          onFocus: (e: React.FocusEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ s: t.s, x: r.left + r.width / 2, y: r.top + r.height / 2, touch: false }); },
          onBlur: () => setTip(null),
        };
        if (linkTo) {
          return (
            <Link key={t.s.symbol} to={linkTo} {...(common as any)}>
              <TileText t={t} pct={pct} compact={compact} />
            </Link>
          );
        }
        return (
          <button key={t.s.symbol} type="button" {...(common as any)}
            onClick={(e: React.MouseEvent) => { if (touchRef.current) { e.preventDefault(); setTip({ s: t.s, x: e.clientX, y: e.clientY, touch: true }); } }}>
            <TileText t={t} pct={pct} compact={compact} />
          </button>
        );
      })}
      {tip && <Tooltip s={tip.s} period={period} x={tip.x} y={tip.y} touch={tip.touch} onClose={() => setTip(null)} />}
    </div>
  );
}

export function Legend({ period }: { period: HeatPeriod }) {
  const m = SCALE[period];
  const steps = [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1].map((f) => f * m);
  return (
    <div className="flex items-center gap-[2px] font-ui text-[10px] text-white" aria-label="Colour scale">
      {steps.map((v) => (
        <span key={v} className="min-w-[34px] px-1 py-[2px] text-center" style={{ background: heatColor(v, period) }}>
          {v === 0 ? "0%" : `${v > 0 ? "+" : ""}${Number.isInteger(v) ? v : v.toFixed(1)}%`}
        </span>
      ))}
    </div>
  );
}

export function MarketStatus({ data, dark }: { data: HeatPayload; dark?: boolean }) {
  const open = data.market.open;
  return (
    <span className={`inline-flex items-center gap-1.5 font-ui text-[11px] font-semibold uppercase tracking-wide ${dark ? "text-[#c9ccd4]" : "text-[#5B5B5B]"}`}>
      <span className={`inline-block h-2 w-2 rounded-full ${open ? "bg-[#30cc5a] animate-pulse" : "bg-[#8a8f9c]"}`} aria-hidden />
      {data.market.label}
    </span>
  );
}

export function IndexBadge({ data, dark }: { data: HeatPayload; dark?: boolean }) {
  const i = data.index;
  if (!i) return null;
  const col = i.changePct == null || i.changePct === 0 ? (dark ? "text-[#c9ccd4]" : "text-[#5B5B5B]") : i.changePct > 0 ? (dark ? "text-[#4fdc78]" : "text-[#1B7A3D]") : (dark ? "text-[#ff6b6e]" : "text-[#E3120B]");
  return (
    <span className="font-ui text-[13px]">
      <span className={dark ? "text-[#9aa0ad]" : "text-[#5B5B5B]"}>GSE-CI </span>
      <b className={dark ? "text-white" : "text-[#121212]"}>{i.level.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>{" "}
      <span className={col}>{i.change != null ? `${i.change > 0 ? "+" : ""}${i.change.toFixed(2)} (${fmtPct(i.changePct)})` : ""}</span>
    </span>
  );
}

type SortKey = "symbol" | "name" | "sector" | "price" | "change" | "pct" | "volume" | "marketCap";

export default function GseHeatmap({ initial }: { initial?: HeatPayload | null }) {
  const q = useGseHeatmap(initial);
  const data = q.data;
  const [period, setPeriod] = useState<HeatPeriod>("d1");
  const [sector, setSector] = useState<string>("All");
  const [view, setView] = useState<"all" | "gainers" | "losers">("all");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "pct", dir: -1 });
  const [winW, setWinW] = useState(1200);
  useEffect(() => { const f = () => setWinW(window.innerWidth); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  const stocks = useMemo(() => data?.stocks ?? [], [data]);
  const sectors = useMemo(() => {
    const cap = new Map<string, number>();
    stocks.forEach((s) => cap.set(s.sector, (cap.get(s.sector) || 0) + (s.marketCap || 0)));
    return [...cap.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  }, [stocks]);
  const shown = sector === "All" ? stocks : stocks.filter((s) => s.sector === sector);
  const available = (k: HeatPeriod) => !!data?.baselines[k] && stocks.some((s) => s.perf[k] != null);
  useEffect(() => { if (data && !available(period)) setPeriod("d1"); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const pLabel = PERIODS.find((p) => p.key === period)!;
  const height = winW < 640 ? 560 : winW < 1024 ? 560 : 640;

  const table = useMemo(() => {
    const rows = shown.filter((s) => view === "all" || (view === "gainers" ? (s.perf[period] ?? 0) > 0 : (s.perf[period] ?? 0) < 0));
    const val = (s: HeatStock): any => (sort.k === "pct" ? s.perf[period] : (s as any)[sort.k]);
    return [...rows].sort((a, b) => {
      const av = val(a), bv = val(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "string") return av.localeCompare(bv) * sort.dir;
      return (av - bv) * sort.dir;
    });
  }, [shown, view, sort, period]);

  const th = (k: SortKey, label: string, cls = "text-right") => (
    <th scope="col" className={`whitespace-nowrap px-2 py-2 ${cls}`} aria-sort={sort.k === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" className="uppercase hover:text-[#121212]" onClick={() => setSort({ k, dir: sort.k === k ? (-sort.dir as 1 | -1) : (k === "symbol" || k === "name" || k === "sector" ? 1 : -1) })}>
        {label}{sort.k === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );

  if (!data) {
    return (
      <div className="flex h-[420px] items-center justify-center bg-[#262931] font-ui text-sm text-[#c9ccd4]">
        {q.isError ? "Market data is unavailable right now. Please try again shortly." : "Loading market map…"}
      </div>
    );
  }

  const unsized = stocks.filter((s) => s.price == null || s.marketCap == null);
  const ups = stocks.filter((s) => (s.perf[period] ?? 0) > 0).length;
  const downs = stocks.filter((s) => (s.perf[period] ?? 0) < 0).length;

  return (
    <div>
      <div className="bg-[#1b1d23] px-3 py-2 md:px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="font-ui text-[11px] font-semibold uppercase tracking-[0.08em] text-[#c9ccd4]">
            GSE · {pLabel.long} performance · {data.market.mode === "live" ? `live ${fmtGmt(data.generatedAt)}` : `close ${fmtDate(data.market.sessionDate)}`}
          </p>
          <span className="flex items-center gap-3">
            <MarketStatus data={data} dark />
            <span className="font-ui text-[11px] text-[#9aa0ad]">Last updated {fmtGmt(data.generatedAt)}</span>
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          <IndexBadge data={data} dark />
          {data.index && <span className="font-ui text-[11px] text-[#9aa0ad]">Index close {fmtDate(data.index.date)} · YTD {fmtPct(data.index.ytdPct)}</span>}
          <span className="font-ui text-[11px] text-[#9aa0ad]">{ups} up · {downs} down · {stocks.length - ups - downs} flat or n/a</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-[#2a2d36] bg-[#1b1d23] px-3 pb-2 md:px-4">
        <div className="inline-flex overflow-hidden border border-[#3a3d48]" role="group" aria-label="Performance period">
          {PERIODS.map((p) => {
            const ok = available(p.key);
            return (
              <button key={p.key} type="button" disabled={!ok} aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
                title={ok ? `Measured from ${fmtDate(data.baselines[p.key])}` : "Not enough history yet"}
                className={`px-3 py-1.5 font-ui text-[12px] font-semibold ${period === p.key ? "bg-[#E3120B] text-white" : "text-[#c9ccd4] hover:bg-[#2a2d36]"} disabled:cursor-not-allowed disabled:opacity-40`}>
                {p.label}
              </button>
            );
          })}
        </div>
        <label className="sr-only" htmlFor="gse-sector">Sector</label>
        <select id="gse-sector" value={sector} onChange={(e) => setSector(e.target.value)}
          className="border border-[#3a3d48] bg-[#14161c] px-2 py-1.5 font-ui text-[12px] text-[#e6e8ee] md:hidden">
          <option value="All">All sectors</option>
          {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <div className="hidden flex-wrap gap-1 md:flex" role="group" aria-label="Filter by sector">
          {["All", ...sectors].map((s) => (
            <button key={s} type="button" aria-pressed={sector === s} onClick={() => setSector(s)}
              className={`border px-2 py-1 font-ui text-[11px] ${sector === s ? "border-white bg-white text-[#121212]" : "border-[#3a3d48] text-[#c9ccd4] hover:border-[#8a8f9c]"}`}>
              {s === "All" ? "All sectors" : s}
            </button>
          ))}
        </div>
      </div>

      <HeatmapCanvas stocks={shown} period={period} height={height} />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1b1d23] px-3 py-2 md:px-4">
        <Legend period={period} />
        <p className="font-ui text-[11px] text-[#9aa0ad]">
          {data.market.mode === "live" ? `Session ${fmtDate(data.market.sessionDate)}, intraday` : `Close of ${fmtDate(data.market.sessionDate)}`}
          {period !== "d1" && data.baselines[period] ? ` · vs close ${fmtDate(data.baselines[period])}` : ""}
          {" · "}Updated {fmtGmt(data.generatedAt)}{q.isFetching ? " · refreshing…" : ""}
        </p>
      </div>
      <p className="mt-2 font-ui text-[11px] text-[#5B5B5B]">
        Tile size shows market capitalisation (price × shares outstanding); colour shows the {pLabel.long} change. Data may be delayed, for information only.
        {unsized.length > 0 && ` Not on the map (no price or market cap): ${unsized.map((s) => s.symbol).join(", ")}.`}
      </p>

      <section className="mt-6" aria-labelledby="gse-movers">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#121212] pt-2">
          <h2 id="gse-movers" className="kicker">Gainers and losers · {pLabel.long}{sector !== "All" ? ` · ${sector}` : ""}</h2>
          <div className="inline-flex border border-[#D9D9D9]" role="group" aria-label="Show">
            {(["all", "gainers", "losers"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setSort({ k: "pct", dir: v === "losers" ? 1 : -1 }); }}
                className={`px-3 py-1 font-ui text-[12px] capitalize ${view === v ? "bg-[#121212] text-white" : "text-[#121212] hover:bg-[#F6F6F6]"}`}>
                {v === "all" ? "All" : v}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] font-ui text-[13px]">
            <thead className="border-b border-[#121212] text-[11px] text-[#5B5B5B]">
              <tr>
                {th("symbol", "Ticker", "text-left")}
                {th("name", "Company", "text-left")}
                {th("sector", "Sector", "text-left hidden md:table-cell")}
                {th("price", "Price (GH₵)")}
                {th("change", "Chg 1D")}
                {th("pct", `% ${pLabel.label}`)}
                {th("volume", "Volume")}
                {th("marketCap", "Market cap")}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF]">
              {table.map((s) => {
                const v = s.perf[period];
                return (
                  <tr key={s.symbol} className="hover:bg-[#F6F6F6]">
                    <td className="px-2 py-1.5 font-bold"><Link to={`/markets/gse/${s.symbol}`} className="hover:underline">{s.symbol}</Link></td>
                    <td className="max-w-[220px] truncate px-2 py-1.5">{s.name}</td>
                    <td className="hidden px-2 py-1.5 text-[#5B5B5B] md:table-cell">{s.sector}</td>
                    <td className="px-2 py-1.5 text-right">{s.price == null ? "No price" : s.price.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-2 py-1.5 text-right">{s.change == null ? "n/a" : `${s.change > 0 ? "+" : ""}${s.change.toFixed(2)}`}</td>
                    <td className="px-2 py-1.5 text-right font-semibold">
                      <span className="inline-block min-w-[64px] px-1.5 py-[1px] text-white" style={{ background: heatColor(v, period) }}>{fmtPct(v)}</span>
                    </td>
                    <td className="px-2 py-1.5 text-right">{fmtInt(s.volume)}</td>
                    <td className="px-2 py-1.5 text-right">{fmtCap(s.marketCap)}</td>
                  </tr>
                );
              })}
              {!table.length && <tr><td colSpan={8} className="px-2 py-4 text-center text-[#5B5B5B]">No stocks in this view.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
