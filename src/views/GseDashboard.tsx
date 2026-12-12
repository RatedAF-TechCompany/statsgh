"use client";
// /markets/gse dashboard (12 Dec 2026): market summary, breadth, movers, sectors, all stocks with
// 30-session sparklines and year-to-date, cedi and T-bill panels, related stories. One RPC.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import dynamic from "next/dynamic";
import { Methodology, PageShell, ShareRow } from "@/components/markets/MarketBits";
import { Sparkline, Bars, BreadthBar } from "@/components/markets/Spark";
import { downloadCsv } from "@/lib/bogRates";
import {
  fetchGseDashboard, fetchGseStories, chg, cediMove, fmtPct, fmtNum, fmtInt, fmtSigned, fmtMoney, tone, arrow,
  isThin, atHigh, atLow, ytd, fmtLongDay, fmtShortDay, type DashStock, type GseDashboard, type DashFx,
} from "@/lib/gseDashboard";

const PriceChart = dynamic(() => import("@/components/markets/PriceChart"), { ssr: false, loading: () => <div className="h-[280px]" aria-hidden /> });
const GSE_URL = "https://gse.com.gh/trading-and-data/";
const BOG_FX = "https://www.bog.gov.gh/treasury-and-the-markets/daily-interbank-fx-rates/";
const BOG_TB = "https://www.bog.gov.gh/treasury-and-the-markets/treasury-bill-rates/";
type Cur = "GHS" | "USD" | "GBP";
type Tab = "session" | "az" | "traded" | "ytd";

const fxAt = (fx: DashFx | undefined, date: string | null | undefined) => {
  if (!fx || !date) return null;
  let best: number | null = null;
  for (const p of fx.series) if (p.date <= date) best = Number(p.mid);
  return best;
};
const words = (n: number) => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][n] ?? String(n);

const Card = ({ title, value, change, pctv, lines, chart, href }: { title: string; value: string; change?: string; pctv?: number | null; lines: React.ReactNode[]; chart?: React.ReactNode; href?: string }) => (
  <div className="border-t-2 border-[#121212] pt-2 pb-3 flex flex-col">
    <h3 className="font-ui text-[11px] uppercase tracking-[0.08em] text-[#5B5B5B]">{href ? <Link to={href} className="hover:underline">{title}</Link> : title}</h3>
    <p className="font-serif text-[26px] leading-tight font-bold text-[#121212] mt-1 tabular-nums">{value}</p>
    {change && <p className={"font-ui text-[13px] tabular-nums " + tone(pctv)}>{arrow(pctv)} {change}{pctv != null && " (" + fmtPct(Math.abs(pctv)).replace("+", "") + ")"}</p>}
    {lines.map((l, i) => <p key={i} className="font-ui text-[12px] text-[#5B5B5B] tabular-nums">{l}</p>)}
    {chart && <div className="mt-2">{chart}</div>}
  </div>
);

const MoverList = ({ title, rows, metric, cur }: { title: string; rows: DashStock[]; metric: (s: DashStock) => React.ReactNode; cur?: string }) => (
  <section className="border-t-2 border-[#121212] pt-2">
    <h3 className="kicker mb-1">{title}</h3>
    {rows.length === 0 ? <p className="font-ui text-[13px] text-[#5B5B5B] py-1">None this session.</p> : (
      <ol className="divide-y divide-[#EFEFEF]">
        {rows.map((s, i) => (
          <li key={s.symbol} className="flex items-center justify-between gap-2 py-1.5 font-ui text-[13px]">
            <Link to={"/markets/gse/" + s.symbol} className="min-w-0 hover:underline"><span className="text-[#757575] mr-1">{i + 1}</span><b>{s.symbol}</b> <span className="text-[#5B5B5B] hidden sm:inline truncate">{s.name}</span></Link>
            <span className="tabular-nums whitespace-nowrap">{metric(s)}</span>
          </li>
        ))}
      </ol>
    )}
  </section>
);

export default function GseDashboard({ lead }: { lead?: string } = {}) {
  const q = useQuery({ queryKey: ["gse-dashboard"], queryFn: fetchGseDashboard, staleTime: 5 * 60e3 });
  const stories = useQuery({ queryKey: ["gse-stories"], queryFn: fetchGseStories, staleTime: 10 * 60e3 });
  const [tab, setTab] = useState<Tab>("session");
  const [term, setTerm] = useState("");
  const [sector, setSector] = useState("All");
  const [cur, setCur] = useState<Cur>("GHS");
  const [chartSeries, setChartSeries] = useState<"ci" | "fsi">("ci");
  const d = q.data as GseDashboard | undefined;

  const view = useMemo(() => {
    if (!d || !d.trade_date) return null;
    const st = d.stocks;
    const traded = st.filter((s) => s.traded);
    const sess = d.sessions || [];
    const today = sess[sess.length - 1];
    const ix = d.index;
    const L = ix.latest, Pv = ix.prev, Wk = ix.week, Ys = ix.year_start;
    const usd = d.fx.USDGHS, gbp = d.fx.GBPGHS, eur = d.fx.EURGHS;
    const rate = (c: Cur, date: string | null | undefined) => (c === "GHS" ? 1 : fxAt(c === "USD" ? usd : gbp, date));
    const sectors = new Map<string, { n: number; traded: number; sum: number; ytdSum: number; ytdN: number; value: number; up: number; down: number }>();
    for (const s of st) {
      const k = s.sector || "Other";
      const o = sectors.get(k) || { n: 0, traded: 0, sum: 0, ytdSum: 0, ytdN: 0, value: 0, up: 0, down: 0 };
      o.n++; o.value += s.value ?? 0;
      if (s.traded) { o.traded++; o.sum += s.pct ?? 0; if ((s.pct ?? 0) > 0) o.up++; if ((s.pct ?? 0) < 0) o.down++; }
      const y = ytd(s); if (y != null) { o.ytdSum += y; o.ytdN++; }
      sectors.set(k, o);
    }
    return { st, traded, sess, today, L, Pv, Wk, Ys, usd, gbp, eur, rate, sectors: [...sectors.entries()].sort((a, b) => b[1].value - a[1].value) };
  }, [d]);

  const table = useMemo(() => {
    if (!view) return [];
    const t = term.trim().toLowerCase();
    const rows = view.st.filter((s) => (sector === "All" || (s.sector || "Other") === sector) && (!t || s.symbol.toLowerCase().includes(t) || s.name.toLowerCase().includes(t)));
    const grp = (s: DashStock) => (!s.traded ? 3 : (s.pct ?? 0) > 0 ? 0 : (s.pct ?? 0) < 0 ? 2 : 1);
    return rows.sort((a, b) => {
      if (tab === "az") return a.name.localeCompare(b.name);
      if (tab === "traded") return (b.value ?? 0) - (a.value ?? 0);
      if (tab === "ytd") return (ytd(b) ?? -1e9) - (ytd(a) ?? -1e9);
      const g = grp(a) - grp(b); if (g) return g;
      if (grp(a) === 0) return (b.pct ?? 0) - (a.pct ?? 0);
      if (grp(a) === 2) return (a.pct ?? 0) - (b.pct ?? 0);
      return (b.value ?? 0) - (a.value ?? 0) || a.name.localeCompare(b.name);
    });
  }, [view, tab, term, sector]);

  const nav = (
    <nav className="font-ui text-[12px] flex flex-wrap gap-x-4 gap-y-1 mb-3" aria-label="Markets pages">
      <span className="font-bold">GSE dashboard</span>
      <Link to="/markets/gse-heatmap" className="underline text-[#E3120B]">Heat map</Link>
      <Link to="/markets/forex" className="underline text-[#E3120B]">Cedi and forex</Link>
      <Link to="/markets/rates" className="underline text-[#E3120B]">T-bills and interest rates</Link>
      <Link to="/companies" className="underline text-[#E3120B]">Listed companies</Link>
    </nav>
  );

  if (q.isLoading) return <PageShell wide title="Ghana Stock Exchange">{nav}<p className="font-ui text-sm text-[#5B5B5B]">Loading…</p></PageShell>;
  if (!view || !d) return <PageShell wide title="Ghana Stock Exchange">{nav}<p className="font-serif text-[17px] text-[#5B5B5B] py-4">Data unavailable: no GSE session is stored yet.</p></PageShell>;

  const { st, traded, sess, today, L, Pv, Wk, Ys, usd, gbp, eur, rate } = view;
  const day = d.trade_date!;
  const ci = L?.gse_ci ?? null, ciPrev = Pv?.gse_ci ?? null;
  const ciDay = chg(ci, ciPrev);
  const rose = today?.rose ?? 0, fell = today?.fell ?? 0, unch = today?.unchanged ?? 0, none = today?.no_trades ?? 0;
  const ledeDir = ciDay == null ? "" : ciDay > 0 ? "up " + fmtPct(ciDay).replace("+", "") : ciDay < 0 ? "down " + fmtPct(-ciDay).replace("+", "") : "unchanged";
  const usdNow = fxAt(usd, L?.trade_date), usdPrev = fxAt(usd, Pv?.trade_date), usdWk = fxAt(usd, Wk?.trade_date), usdYs = usd?.year_start && Ys && usd.year_start.date <= Ys.trade_date ? Number(usd.year_start.mid) : null;
  const inUsd = (now: number | null, then: number | null, rNow: number | null, rThen: number | null) => (now == null || then == null || !rNow || !rThen ? null : chg(now / rNow, then / rThen));
  const series = (d.index.series || []).filter((r) => r[chartSeries] != null).map((r) => ({ date: r.date, value: Number(r[chartSeries]) }));
  const spark30 = (k: "ci" | "fsi" | "cap_m") => (d.index.series || []).slice(-31).map((r) => (r[k] == null ? null : Number(r[k])));
  const capNow = L?.market_cap_m != null ? L.market_cap_m * 1e6 : null;
  const capPrev = Pv?.market_cap_m != null ? Pv.market_cap_m * 1e6 : null;

  const gainers = traded.filter((s) => (s.pct ?? 0) > 0).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)).slice(0, 5);
  const losers = traded.filter((s) => (s.pct ?? 0) < 0).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)).slice(0, 5);
  const most = traded.slice().sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 5);
  const ytdRank = st.filter((s) => ytd(s) != null).sort((a, b) => ytd(b)! - ytd(a)!);
  const highs = st.filter(atHigh), lows = st.filter(atLow);
  const r = rate(cur, day);
  const money = (v: number | null) => (v == null || r == null ? "—" : fmtNum(v / r, cur === "GHS" ? 2 : 4));

  const fxRow = (code: "USD" | "GBP" | "EUR", fx: DashFx | undefined) => {
    if (!fx || !fx.series.length) return null;
    const s = fx.series, last = s[s.length - 1], prev = s[s.length - 2];
    return { code, last, prev, d: prev ? Number(last.mid) - Number(prev.mid) : null, ys: fx.year_start, first: fx.first };
  };
  const fxRows = [fxRow("USD", usd), fxRow("GBP", gbp), fxRow("EUR", eur)].filter(Boolean) as NonNullable<ReturnType<typeof fxRow>>[];
  const fxDate = fxRows[0]?.last.date;
  const ytdFx = fxRows.filter((f) => f.ys && f.ys.date < (f.last.date.slice(0, 4) + "-01-01"));
  const sinceFx = fxRows[0]?.first;

  const tb = d.tbills || [];
  const tbDates = [...new Set(tb.map((t) => t.issue_date))].sort();
  const tbLast = tbDates[tbDates.length - 1], tbPrev = tbDates[tbDates.length - 2];
  const tenor = (n: number) => {
    const s = tb.filter((t) => t.tenor === n);
    const l = s.find((t) => t.issue_date === tbLast), p = s.find((t) => t.issue_date === tbPrev);
    return { n, l, p, spark: s.map((t) => Number(t.rate)) };
  };

  return (
    <PageShell wide kicker={<><Link to="/markets-data" className="hover:underline">Markets &amp; Data</Link> · Markets</>} title="Ghana Stock Exchange today"
      intro={<>{lead && <p className="text-[#121212] mb-2" data-indicator-lead>{lead}</p>}
        {ci != null && <>{!lead && <>The GSE Composite Index closed at <b className="text-[#121212]">{fmtNum(ci)}</b> on {fmtLongDay(L!.trade_date)}{ledeDir && ", " + ledeDir}. </>}{words(rose)} {rose === 1 ? "stock" : "stocks"} rose, {fell} fell, {unch} traded unchanged and {none} did not trade.</>}</>}>
      {nav}

      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#D9D9D9] py-2 mb-4 font-ui text-[12px]">
        <span><b>{fmtLongDay(day)} close</b> · end-of-day, delayed · prices in {cur}</span>
        <span role="group" aria-label="Show prices in" className="flex gap-1">
          {(["GHS", "USD", "GBP"] as Cur[]).map((c) => (
            <button key={c} onClick={() => setCur(c)} aria-pressed={cur === c} disabled={c !== "GHS" && rate(c, day) == null}
              className={"px-2 py-0.5 border " + (cur === c ? "bg-[#121212] text-white border-[#121212]" : "border-[#D9D9D9] hover:border-[#121212] disabled:opacity-40")}>{c}</button>
          ))}
        </span>
      </div>

      <section aria-labelledby="summary-h">
        <h2 id="summary-h" className="kicker mb-2">Market summary</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
          <Card title="GSE Composite Index" value={fmtNum(ci)} change={fmtSigned(ci != null && ciPrev != null ? ci - ciPrev : null)} pctv={ciDay}
            lines={[<>Week {fmtPct(chg(ci, Wk?.gse_ci))} · year to date <b className={tone(chg(ci, Ys?.gse_ci))}>{fmtPct(chg(ci, Ys?.gse_ci))}</b></>,
              ...(usdNow ? [<>In US dollars: {fmtPct(inUsd(ci, ciPrev, usdNow, usdPrev))} day · {fmtPct(inUsd(ci, Wk?.gse_ci ?? null, usdNow, usdWk))} week{usdYs ? " · " + fmtPct(inUsd(ci, Ys?.gse_ci ?? null, usdNow, usdYs)) + " year" : ""}</>] : [])]}
            chart={<Sparkline values={spark30("ci")} width={220} height={36} label="GSE-CI, last 30 sessions" />} />
          <Card title="GSE Financial Stocks Index" value={fmtNum(L?.gse_fsi)} change={fmtSigned(L?.gse_fsi != null && Pv?.gse_fsi != null ? L.gse_fsi - Pv.gse_fsi : null)} pctv={chg(L?.gse_fsi, Pv?.gse_fsi)}
            lines={[<>Week {fmtPct(chg(L?.gse_fsi, Wk?.gse_fsi))} · year to date <b className={tone(chg(L?.gse_fsi, Ys?.gse_fsi))}>{fmtPct(chg(L?.gse_fsi, Ys?.gse_fsi))}</b></>]}
            chart={<Sparkline values={spark30("fsi")} width={220} height={36} label="GSE-FSI, last 30 sessions" />} />
          <Card title="Market capitalisation" value={capNow != null && r ? fmtMoney(capNow / r, cur) : "—"} change={capNow != null && capPrev != null && r ? fmtMoney((capNow - capPrev) / r, cur).replace(/^/, capNow >= capPrev ? "+" : "") : undefined} pctv={chg(capNow, capPrev)}
            lines={[<>Week {fmtPct(chg(L?.market_cap_m, Wk?.market_cap_m))} · year to date {fmtPct(chg(L?.market_cap_m, Ys?.market_cap_m))}</>]}
            chart={<Sparkline values={spark30("cap_m")} width={220} height={36} label="Market capitalisation, last 30 sessions" />} />
          <Card title={fmtLongDay(day).split(" ")[0] + "'s trade"} value={today && r ? fmtMoney(today.value / r, cur) : "—"}
            lines={[<>{today ? (today.volume / 1e6).toFixed(2) + "m shares" : "—"} · 30-session average {fmtMoney(sess.reduce((a, s) => a + s.value, 0) / Math.max(1, sess.length) / (r || 1), cur)}</>,
              <><span className="text-[#1B7A3D]">{rose} rose</span> · <span className="text-[#B30E08]">{fell} fell</span> · {unch} unchanged · {none} no trades</>]}
            chart={<Bars values={sess.slice(-30).map((s) => s.value)} width={220} height={36} label="Value traded, last 30 sessions" />} />
        </div>
      </section>

      <section className="py-6" aria-labelledby="chart-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
          <h2 id="chart-h" className="kicker">{chartSeries === "ci" ? "GSE Composite Index" : "GSE Financial Stocks Index"}, history</h2>
          <span className="font-ui text-[12px] flex gap-3">
            <button onClick={() => setChartSeries("ci")} className={chartSeries === "ci" ? "font-bold" : "underline text-[#E3120B]"}>GSE-CI</button>
            <button onClick={() => setChartSeries("fsi")} className={chartSeries === "fsi" ? "font-bold" : "underline text-[#E3120B]"}>GSE-FSI</button>
          </span>
        </div>
        <PriceChart data={series} unit="" dp={2} initial="YTD" label={chartSeries === "ci" ? "GSE Composite Index" : "GSE Financial Stocks Index"} />
        {ci != null && <ShareRow text={"GSE Composite Index closed at " + fmtNum(ci) + " on " + fmtLongDay(L!.trade_date) + ", " + fmtPct(chg(ci, Ys?.gse_ci)) + " this year"} path="/markets/gse" />}
      </section>

      <section className="py-2" aria-labelledby="breadth-h">
        <h2 id="breadth-h" className="kicker mb-2">Market breadth</h2>
        <BreadthBar rose={rose} fell={fell} unchanged={unch} none={none} />
        <p className="font-ui text-[12px] text-[#5B5B5B] mt-1">{fmtShortDay(day)}: {rose} rose, {fell} fell, {unch} unchanged, {none} did not trade.{highs.length > 0 && <> At a 52-week high: {highs.map((s) => s.symbol).join(", ")}.</>}{lows.length > 0 && <> At a 52-week low: {lows.map((s) => s.symbol).join(", ")}.</>}</p>
        <div className="mt-3 overflow-x-auto">
          <div className="flex items-end gap-[3px] h-16 min-w-[420px]" role="img" aria-label="Stocks rising and falling, last 30 sessions">
            {sess.slice(-30).map((s) => {
              const m = Math.max(1, ...sess.slice(-30).map((x) => Math.max(x.rose, x.fell)));
              return (
                <div key={s.date} className="flex-1 flex flex-col justify-end items-stretch h-full" title={fmtShortDay(s.date) + ": " + s.rose + " rose, " + s.fell + " fell"}>
                  <div style={{ height: (s.rose / m) * 50 + "%" }} className="bg-[#1B7A3D]" />
                  <div style={{ height: (s.fell / m) * 50 + "%" }} className="bg-[#B30E08]" />
                </div>
              );
            })}
          </div>
          <p className="font-ui text-[10px] text-[#757575] mt-1">Rises (green) and falls (red) per session, last 30 sessions, {fmtShortDay(sess.slice(-30)[0]?.date ?? day)} to {fmtShortDay(day)}.</p>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 py-6" aria-label="Movers">
        <MoverList title="Top gainers" rows={gainers} metric={(s) => <span className={tone(s.pct)}>{fmtPct(s.pct)}</span>} />
        <MoverList title="Top losers" rows={losers} metric={(s) => <span className={tone(s.pct)}>{fmtPct(s.pct)}</span>} />
        <MoverList title="Most traded (value)" rows={most} metric={(s) => <span>{fmtMoney(s.value != null && r ? s.value / r : null, cur)}</span>} />
        <MoverList title="Best this year" rows={ytdRank.slice(0, 5)} metric={(s) => <span className={tone(ytd(s))}>{fmtPct(ytd(s), 1)}</span>} />
      </section>

      <section className="py-4" aria-labelledby="stocks-h">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-2">
          <h2 id="stocks-h" className="kicker">Stocks <span className="text-[#757575]">{st.length}</span></h2>
          <div role="tablist" className="flex gap-1 font-ui text-[12px]">
            {([["session", "By session"], ["az", "A–Z"], ["traded", "Most traded"], ["ytd", "Year to date"]] as [Tab, string][]).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={"px-2 py-1 border " + (tab === k ? "bg-[#121212] text-white border-[#121212]" : "border-[#D9D9D9] hover:border-[#121212]")}>{l}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 mb-2 font-ui text-[13px]">
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search company or ticker" aria-label="Search stocks" className="border border-[#D9D9D9] px-2 py-1.5 w-full sm:w-64" />
          <select value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Filter by sector" className="border border-[#D9D9D9] px-2 py-1.5">
            {["All", ...view.sectors.map(([s]) => s).sort()].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className="underline text-[#E3120B] text-[12px]" onClick={() => downloadCsv("gse-" + day + ".csv", [["date", "symbol", "company", "sector", "close_ghs", "change_ghs", "change_pct", "ytd_pct", "volume", "value_ghs"],
            ...table.map((s) => [day, s.symbol, s.name, s.sector ?? "", s.close, s.change ?? "", s.pct ?? "", ytd(s) == null ? "" : Number(ytd(s)!.toFixed(2)), s.volume ?? "", s.value ?? ""])])}>Download CSV</button>
        </div>
        <div className="overflow-x-auto -mx-4 md:mx-0">
          <table className="w-full font-ui text-[13px] tabular-nums">
            <thead className="border-b border-[#121212] text-[11px] uppercase tracking-wide text-[#5B5B5B]">
              <tr>
                <th className="text-left py-2 pl-4 md:pl-2 pr-2">Company</th>
                <th className="text-right px-2">Close, {cur}</th>
                <th className="text-right px-2 hidden sm:table-cell">Change</th>
                <th className="text-right px-2">%</th>
                <th className="text-right px-2 hidden md:table-cell">YTD</th>
                <th className="text-right px-2 hidden lg:table-cell">Volume</th>
                <th className="text-right px-2 hidden md:table-cell">Value, {cur}</th>
                <th className="text-right pr-4 md:pr-2 pl-2 hidden sm:table-cell">30 sessions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF]">
              {table.map((s) => (
                <tr key={s.symbol} className="hover:bg-[#FAFAFA]">
                  <td className="py-2 pl-4 md:pl-2 pr-2">
                    <Link to={"/markets/gse/" + s.symbol} className="font-semibold text-[#121212] hover:underline">{s.name}</Link>
                    <div className="text-[11px] text-[#757575] flex flex-wrap gap-x-1.5 items-center">
                      <span>{s.symbol}</span>
                      {s.sector && <span className="hidden sm:inline">· {s.sector}</span>}
                      {s.traded && <span>· {fmtInt(s.volume)} shares</span>}
                      {!s.traded && <span>· no trades</span>}
                      {isThin(s) && <span className="border border-[#D9A400] text-[#8A6A00] px-1 leading-4" title="Under 5,000 shares or under GHS 20,000 traded">thin trade</span>}
                      {atHigh(s) && <span className="border border-[#1B7A3D] text-[#1B7A3D] px-1 leading-4">52-week high</span>}
                      {atLow(s) && <span className="border border-[#B30E08] text-[#B30E08] px-1 leading-4">52-week low</span>}
                    </div>
                  </td>
                  <td className="text-right px-2 font-semibold">{money(s.close)}</td>
                  <td className={"text-right px-2 hidden sm:table-cell " + tone(s.change)}>{s.traded ? fmtSigned(s.change) : "—"}</td>
                  <td className={"text-right px-2 " + tone(s.pct)}>{s.traded ? fmtPct(s.pct) : "—"}</td>
                  <td className={"text-right px-2 hidden md:table-cell " + tone(ytd(s))}>{fmtPct(ytd(s), 1)}</td>
                  <td className="text-right px-2 hidden lg:table-cell">{s.traded ? fmtInt(s.volume) : "—"}</td>
                  <td className="text-right px-2 hidden md:table-cell">{s.traded && s.value != null && r ? fmtInt(s.value / r) : "—"}</td>
                  <td className="text-right pr-4 md:pr-2 pl-2 hidden sm:table-cell"><Sparkline values={s.spark || []} label={s.name + ", last 30 sessions"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {table.length === 0 && <p className="font-ui text-[13px] text-[#5B5B5B] py-3">No stock matches that search.</p>}
        <p className="font-ui text-[11px] text-[#757575] mt-2">Thin trade: under 5,000 shares or under GHS 20,000 changed hands. YTD compares with the {Ys ? fmtShortDay(Ys.trade_date) + " " + Ys.trade_date.slice(0, 4) : "last 2025"} close.{cur !== "GHS" && r && <> {cur} prices use the Bank of Ghana mid-rate on or before {fmtShortDay(day)} ({fmtNum(r, 4)} GHS per {cur}).</>}</p>
      </section>

      <section className="py-4" aria-labelledby="sector-h">
        <h2 id="sector-h" className="kicker mb-2">Sectors · {fmtShortDay(day)}</h2>
        <div className="overflow-x-auto">
          <table className="w-full font-ui text-[13px] tabular-nums">
            <thead className="border-b border-[#121212] text-[11px] uppercase tracking-wide text-[#5B5B5B]"><tr><th className="text-left py-2 px-2">Sector</th><th className="text-right px-2">Stocks</th><th className="text-right px-2">Up / down</th><th className="text-right px-2 hidden sm:table-cell">Avg day move</th><th className="text-right px-2">Avg YTD</th><th className="text-right px-2">Value, GHS</th></tr></thead>
            <tbody className="divide-y divide-[#EFEFEF]">
              {view.sectors.map(([k, o]) => (
                <tr key={k} className="cursor-pointer hover:bg-[#FAFAFA]" onClick={() => { setSector(k); document.getElementById("stocks-h")?.scrollIntoView({ behavior: "smooth" }); }}>
                  <td className="py-1.5 px-2 underline decoration-[#D9D9D9]">{k}</td><td className="text-right px-2">{o.n}</td><td className="text-right px-2">{o.up} / {o.down}</td>
                  <td className={"text-right px-2 hidden sm:table-cell " + tone(o.traded ? o.sum / o.traded : null)}>{o.traded ? fmtPct(o.sum / o.traded) : "—"}</td>
                  <td className={"text-right px-2 " + tone(o.ytdN ? o.ytdSum / o.ytdN : null)}>{o.ytdN ? fmtPct(o.ytdSum / o.ytdN, 1) : "—"}</td>
                  <td className="text-right px-2">{fmtInt(o.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="font-ui text-[11px] text-[#757575] mt-1">Simple averages of the stocks in each sector (not weighted by size). Click a sector to filter the stocks table.</p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 py-6">
        <section aria-labelledby="cedi-h" className="border-t-2 border-[#121212] pt-2">
          <h2 id="cedi-h" className="kicker mb-1">Cedi · BoG reference{fxDate && " · " + fmtShortDay(fxDate)}</h2>
          {fxRows.length === 0 ? <p className="font-ui text-[13px] text-[#5B5B5B]">No Bank of Ghana rates stored.</p> : (
            <>
              <table className="w-full font-ui text-[13px] tabular-nums">
                <thead className="text-[11px] uppercase text-[#5B5B5B] border-b border-[#D9D9D9]"><tr><th className="text-left py-1">GHS per unit</th><th className="text-right">Rate</th><th className="text-right">Change</th><th className="text-right">30 sessions</th></tr></thead>
                <tbody className="divide-y divide-[#EFEFEF]">
                  {fxRows.map((f) => (
                    <tr key={f.code}><td className="py-1.5">{f.code === "USD" ? "US dollar" : f.code === "GBP" ? "British pound" : "Euro"}</td><td className="text-right font-semibold">{fmtNum(Number(f.last.mid), 4)}</td>
                      <td className={"text-right " + tone(f.d == null ? null : -f.d)}>{fmtSigned(f.d, 4)}</td>
                      <td className="text-right"><Sparkline values={(f.code === "USD" ? usd : f.code === "GBP" ? gbp : eur)!.series.slice(-30).map((p) => -Number(p.mid))} width={80} height={22} label={"Cedi against the " + f.code + ", last 30 sessions (up = cedi stronger)"} /></td></tr>
                  ))}
                </tbody>
              </table>
              <p className="font-serif text-[15px] text-[#121212] mt-2">
                {ytdFx.length === fxRows.length
                  ? <>This year the cedi has {fxRows.map((f) => { const m = cediMove(Number(f.last.mid), Number(f.ys!.mid)); return (m! < 0 ? "lost " : "gained ") + fmtPct(Math.abs(m!), 1).replace("+", "") + " to the " + (f.code === "USD" ? "dollar" : f.code === "GBP" ? "pound" : "euro"); }).join(", ").replace(/, ([^,]*)$/, " and $1")}.</>
                  : sinceFx && <>Since {fmtShortDay(sinceFx.date)} {sinceFx.date.slice(0, 4)} (the start of our stored BoG series), the cedi has {fxRows.map((f) => { const m = cediMove(Number(f.last.mid), Number(f.first!.mid)); return (m! < 0 ? "lost " : "gained ") + fmtPct(Math.abs(m!), 1).replace("+", "") + " to the " + (f.code === "USD" ? "dollar" : f.code === "GBP" ? "pound" : "euro"); }).join(", ").replace(/, ([^,]*)$/, " and $1")}.</>}
              </p>
              <p className="font-ui text-[11px] text-[#757575] mt-1">Bank of Ghana interbank mid-rates. Sparklines point up when the cedi strengthens. <a href={BOG_FX} target="_blank" rel="noopener noreferrer" className="underline">Source: Bank of Ghana</a> · <Link to="/markets/forex" className="underline text-[#E3120B]">All cedi rates</Link></p>
            </>
          )}
        </section>

        <section aria-labelledby="tb-h" className="border-t-2 border-[#121212] pt-2">
          <h2 id="tb-h" className="kicker mb-1">Treasury bills{tbLast && " · tender " + (tb.find((t) => t.issue_date === tbLast)?.tender_no ?? "") + ", issued " + fmtShortDay(tbLast)}</h2>
          {!tbLast ? <p className="font-ui text-[13px] text-[#5B5B5B]">No auction results stored.</p> : (
            <>
              <table className="w-full font-ui text-[13px] tabular-nums">
                <thead className="text-[11px] uppercase text-[#5B5B5B] border-b border-[#D9D9D9]"><tr><th className="text-left py-1">Bill</th><th className="text-right">Interest rate</th><th className="text-right">Change, pts</th><th className="text-right">Past year</th></tr></thead>
                <tbody className="divide-y divide-[#EFEFEF]">
                  {[91, 182, 364].map(tenor).filter((t) => t.l).map((t) => (
                    <tr key={t.n}><td className="py-1.5">{t.n}-day</td><td className="text-right font-semibold">{fmtNum(Number(t.l!.rate), 2)}%</td>
                      <td className="text-right text-[#5B5B5B]">{t.p ? fmtSigned(Number(t.l!.rate) - Number(t.p.rate), 2) : "—"}</td>
                      <td className="text-right"><Sparkline values={t.spark} width={80} height={22} label={t.n + "-day rate, past year"} /></td></tr>
                  ))}
                </tbody>
              </table>
              <p className="font-ui text-[11px] text-[#757575] mt-2">Weighted average interest rates at the weekly auction. <a href={BOG_TB} target="_blank" rel="noopener noreferrer" className="underline">Source: Bank of Ghana</a> · <Link to="/markets/rates" className="underline text-[#E3120B]">All interest rates</Link></p>
            </>
          )}
        </section>
      </div>

      {(stories.data?.length ?? 0) > 0 && (
        <section className="py-4 border-t border-[#D9D9D9]" aria-labelledby="stories-h">
          <h2 id="stories-h" className="kicker mb-2">Latest StatsGH market stories</h2>
          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
            {stories.data!.map((a) => (
              <li key={a.id}><Link to={"/" + a.category_slug + "/" + a.slug} className="font-serif text-[16px] leading-snug hover:text-[#E3120B]">{a.title}</Link>
                {a.published_at && <span className="block font-ui text-[11px] text-[#757575]">{new Date(a.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" })}</span>}</li>
            ))}
          </ul>
        </section>
      )}

      <Methodology>
        <p>Share prices, index levels, market capitalisation and volumes are the Ghana Stock Exchange's own end-of-day figures from its public <a className="underline" href={GSE_URL} target="_blank" rel="noopener noreferrer">Trading and data</a> tables. StatsGH stores each session (from January 2024) and refreshes after the close each trading day. "Close" is the GSE closing price, a volume-weighted average. These are delayed figures, not live prices.</p>
        <p>Week and year-to-date changes compare with the closest stored session on or before the same day a week earlier and the last session of the previous year. 52-week highs and lows use stored closing prices. Value traded is in GHS; shares are counts.</p>
        <p>Exchange rates are Bank of Ghana interbank mid-rates; Treasury bill rates are the Bank of Ghana's weighted average auction results. Dates are the source's own dates; times are UK time.</p>
      </Methodology>
    </PageShell>
  );
}
