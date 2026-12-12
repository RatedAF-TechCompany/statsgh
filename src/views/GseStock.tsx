"use client";
// GSE stock page (rebuilt 12 Dec 2026): range chart (1M–All) with volume, returns table, 52-week
// range bar, liquidity, sector peers with YTD, related StatsGH stories. Data: gse_stock_history RPC
// (full stored history from Jan 2024) plus the dashboard payload for peers.
import { useMemo } from "react";
import dynamic from "next/dynamic";
import { FollowButton } from "@/components/FollowButton";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Methodology, PageShell, ShareRow } from "@/components/markets/MarketBits";
import { Sparkline } from "@/components/markets/Spark";
import { downloadCsv } from "@/lib/bogRates";
import { fetchCompanyArticles } from "@/lib/companiesData";
import { fetchGseDashboard, fetchStockHistory, chg, fmtPct, fmtNum, fmtInt, fmtSigned, fmtMoney, tone, arrow, ytd, fmtLongDay, fmtShortDay, isThin, type HistRow } from "@/lib/gseDashboard";

const PriceChart = dynamic(() => import("@/components/markets/PriceChart"), { ssr: false, loading: () => <div className="h-[280px]" aria-hidden /> });
const GSE_URL = "https://gse.com.gh/trading-and-data/";

/** Close on the latest stored session on or before the date. */
const closeOn = (h: HistRow[], date: string) => { let c: number | null = null; for (const r of h) { if (r.date <= date) c = r.close; else break; } return c; };
const minus = (d: string, days: number) => new Date(Date.parse(d + "T00:00:00Z") - days * 864e5).toISOString().slice(0, 10);

const GseStock = ({ lead }: { lead?: string } = {}) => {
  const { symbol: raw } = useParams();
  const symbol = String(raw || "").toUpperCase();
  const hist = useQuery({ queryKey: ["gse-stock-history", symbol], queryFn: () => fetchStockHistory(symbol), enabled: !!symbol, staleTime: 5 * 60e3 });
  const dash = useQuery({ queryKey: ["gse-dashboard"], queryFn: fetchGseDashboard, staleTime: 5 * 60e3 });
  const related = useQuery({ queryKey: ["company-articles", symbol], queryFn: () => fetchCompanyArticles(symbol, false), enabled: !!symbol, staleTime: 10 * 60e3 });
  const h = hist.data || [];
  const me = dash.data?.stocks.find((s) => s.symbol === symbol);
  const l = h[h.length - 1];

  const stats = useMemo(() => {
    if (!l) return null;
    const ystart = h.filter((r) => r.date < l.date.slice(0, 4) + "-01-01").pop()?.close ?? null;
    const win = h.filter((r) => r.date > minus(l.date, 365));
    const hi = Math.max(...win.map((r) => r.close)), lo = Math.min(...win.map((r) => r.close));
    const last30 = h.slice(-30);
    const tradedDays = last30.filter((r) => (r.volume ?? 0) > 0).length;
    const avgVal = last30.reduce((a, r) => a + (r.value ?? 0), 0) / Math.max(1, last30.length);
    const ret = (days: number) => chg(l.close, closeOn(h, minus(l.date, days)));
    return {
      ystart, hi, lo, tradedDays, avgVal, n30: last30.length,
      returns: [["1 week", ret(7)], ["1 month", ret(30)], ["3 months", ret(91)], ["6 months", ret(182)], ["Year to date", chg(l.close, ystart)], ["1 year", h[0].date <= minus(l.date, 365) ? ret(365) : null]] as [string, number | null][],
    };
  }, [h, l]);

  if (hist.isLoading) return <PageShell title={symbol}><p className="font-ui text-sm text-[#5B5B5B]">Loading…</p></PageShell>;
  if (!l || !stats) return (
    <PageShell title={symbol} kicker={<Link to="/markets/gse" className="hover:underline">Ghana Stock Exchange</Link>}>
      <p className="font-serif text-[17px] text-[#5B5B5B] py-4">Data unavailable: no GSE prices are stored for "{symbol}". <Link to="/markets/gse" className="underline text-[#E3120B]">See all GSE stocks</Link>.</p>
    </PageShell>
  );

  const name = me?.name ?? symbol;
  const sector = me?.sector ?? null;
  const prev = h.length > 1 ? h[h.length - 2].close : null;
  const dayCh = me ? me.change : prev != null ? l.close - prev : null;
  const dayPct = me ? me.pct : chg(l.close, prev);
  const traded = (l.volume ?? 0) > 0;
  const pos = stats.hi > stats.lo ? ((l.close - stats.lo) / (stats.hi - stats.lo)) * 100 : 50;
  const peers = (dash.data?.stocks || []).filter((s) => sector && s.sector === sector && s.symbol !== symbol);

  return (
    <PageShell wide kicker={<><Link to="/markets/gse" className="hover:underline">Ghana Stock Exchange</Link>{sector && " · " + sector}</>} title={name + " (" + symbol + ")"}
      intro={<>{lead && <p className="text-[#121212] mb-2" data-indicator-lead>{lead}</p>}
        {!lead && <>{name} closed at <b className="text-[#121212]">GHS {fmtNum(l.close)}</b> on {fmtLongDay(l.date)}{traded ? ", " + (dayPct ? (dayPct > 0 ? "up " : "down ") + fmtPct(Math.abs(dayPct)).replace("+", "") : "unchanged") : ", with no shares traded"}. </>}{stats.returns[4][1] != null && <>The share price is {fmtPct(stats.returns[4][1], 1)} this year{stats.returns[5][1] != null && <> and {fmtPct(stats.returns[5][1], 1)} over 12 months</>}.</>}</>}>
      <nav className="font-ui text-[12px] flex flex-wrap gap-4 mb-3"><Link to="/markets/gse" className="underline text-[#E3120B]">GSE dashboard</Link><Link to="/markets/gse-heatmap" className="underline text-[#E3120B]">Heat map</Link>{me?.slug && <Link to={"/companies/" + me.slug} className="underline text-[#E3120B]">Company profile</Link>}</nav>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 border-t-4 border-[#E3120B] bg-[#F6F6F6] p-4">
        <div><p className="font-ui text-[11px] uppercase tracking-wide text-[#5B5B5B]">Close, GHS</p><p className="font-serif text-[26px] font-bold tabular-nums">{fmtNum(l.close)}</p>
          <p className={"font-ui text-[13px] tabular-nums " + tone(dayPct)}>{traded ? <>{arrow(dayPct)} {fmtSigned(dayCh)} ({fmtPct(dayPct)})</> : "No trades this session"}</p></div>
        <div><p className="font-ui text-[11px] uppercase tracking-wide text-[#5B5B5B]">Year to date</p><p className={"font-serif text-[26px] font-bold tabular-nums " + tone(stats.returns[4][1])}>{fmtPct(stats.returns[4][1], 1)}</p>
          <p className="font-ui text-[12px] text-[#5B5B5B]">{stats.ystart != null ? "From GHS " + fmtNum(stats.ystart) + " at end-" + (Number(l.date.slice(0, 4)) - 1) : "No end-of-year price stored"}</p></div>
        <div className="col-span-2 lg:col-span-1"><p className="font-ui text-[11px] uppercase tracking-wide text-[#5B5B5B]">52-week range (closes)</p>
          <div className="relative h-2 bg-[#DADADA] mt-3 mb-1" role="img" aria-label={"Close is " + Math.round(pos) + "% of the way from the 52-week low to the high"}>
            <span className="absolute -top-1 h-4 w-1 bg-[#121212]" style={{ left: "calc(" + pos + "% - 2px)" }} />
          </div>
          <p className="font-ui text-[12px] text-[#5B5B5B] flex justify-between tabular-nums"><span>{fmtNum(stats.lo)}</span><span>{fmtNum(stats.hi)}</span></p></div>
        <div className="col-span-2 lg:col-span-1"><p className="font-ui text-[11px] uppercase tracking-wide text-[#5B5B5B]">Liquidity, last {stats.n30} sessions</p>
          <p className="font-serif text-[20px] font-bold tabular-nums">{stats.tradedDays} of {stats.n30} <span className="font-ui text-[12px] font-normal text-[#5B5B5B]">sessions traded</span></p>
          <p className="font-ui text-[12px] text-[#5B5B5B]">Average {fmtMoney(stats.avgVal)} a session{me && isThin(me) && " · thin trade today"}</p></div>
      </div>
      <p className="font-ui text-[11px] text-[#757575] mt-1">Source: <a href={GSE_URL} target="_blank" rel="noopener noreferrer" className="underline">Ghana Stock Exchange</a>, end-of-day, delayed · last session {fmtShortDay(l.date)} {l.date.slice(0, 4)}{traded && <> · {fmtInt(l.volume)} shares, GHS {fmtInt(l.value)}</>}</p>
      <div className="my-2"><FollowButton type="company" targetKey={symbol} label={name} /></div>

      <section className="py-4" aria-labelledby="ph">
        <h2 id="ph" className="kicker mb-2">Share price, GHS</h2>
        <PriceChart data={h.map((r) => ({ date: r.date, value: r.close, volume: r.volume }))} unit="GHS" label={name + " share price"} initial="1Y" />
        <p className="font-ui text-[11px] text-[#757575] mt-1">{h.length} stored sessions from {fmtShortDay(h[0].date)} {h[0].date.slice(0, 4)}. Days with no trades carry the last price. ·{" "}
          <button className="underline text-[#E3120B]" onClick={() => downloadCsv(symbol + "-gse.csv", [["date", "close_ghs", "change_pct", "volume", "value_ghs"], ...h.map((r) => [r.date, r.close, r.pct ?? "", r.volume ?? "", r.value ?? ""])])}>Download CSV</button></p>
        <ShareRow text={name + " (" + symbol + ") closed at GHS " + fmtNum(l.close) + " on the GSE, " + fmtPct(stats.returns[4][1], 1) + " this year"} path={"/markets/gse/" + symbol} />
      </section>

      <section className="py-2" aria-labelledby="rh">
        <h2 id="rh" className="kicker mb-2">Price change</h2>
        <div className="grid grid-cols-3 sm:grid-cols-6 border-y border-[#D9D9D9] divide-x divide-[#EFEFEF]">
          {stats.returns.map(([k, v]) => (
            <div key={k} className="p-2 text-center"><p className="font-ui text-[11px] text-[#5B5B5B]">{k}</p><p className={"font-ui text-[15px] font-semibold tabular-nums " + tone(v)}>{fmtPct(v, 1)}</p></div>
          ))}
        </div>
        <p className="font-ui text-[11px] text-[#757575] mt-1">Close compared with the last stored close on or before each date. Share prices only; dividends are not included.</p>
      </section>

      {peers.length > 0 && (
        <section className="py-4" aria-labelledby="peers-h">
          <h2 id="peers-h" className="kicker mb-2">Other {sector} stocks</h2>
          <table className="w-full font-ui text-[13px] tabular-nums">
            <thead className="border-b border-[#121212] text-[11px] uppercase text-[#5B5B5B]"><tr><th className="text-left py-1.5">Company</th><th className="text-right">Close</th><th className="text-right">Day</th><th className="text-right">YTD</th><th className="text-right hidden sm:table-cell">30 sessions</th></tr></thead>
            <tbody className="divide-y divide-[#EFEFEF]">
              {peers.map((p) => (
                <tr key={p.symbol}><td className="py-1.5"><Link to={"/markets/gse/" + p.symbol} className="hover:underline"><b>{p.symbol}</b> <span className="text-[#5B5B5B]">{p.name}</span></Link></td>
                  <td className="text-right">{fmtNum(p.close)}</td><td className={"text-right " + tone(p.pct)}>{p.traded ? fmtPct(p.pct) : "—"}</td><td className={"text-right " + tone(ytd(p))}>{fmtPct(ytd(p), 1)}</td>
                  <td className="text-right hidden sm:table-cell"><Sparkline values={p.spark || []} label={p.name + ", last 30 sessions"} /></td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {(related.data?.length ?? 0) > 0 && (
        <section className="py-4" aria-labelledby="rel-h">
          <h2 id="rel-h" className="kicker mb-2">Related StatsGH stories</h2>
          <ul className="space-y-2">
            {related.data!.slice(0, 6).map((a) => (
              <li key={a.id}><Link to={"/" + a.category_slug + "/" + a.slug} className="font-serif text-[16px] hover:text-[#E3120B]">{a.title}</Link>
                {a.published_at && <span className="block font-ui text-[11px] text-[#757575]">{new Date(a.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" })}</span>}</li>
            ))}
          </ul>
        </section>
      )}

      <Methodology>
        <p>Prices are the Ghana Stock Exchange's published end-of-day figures, stored by StatsGH each trading day (history from January 2024). "Close" is the GSE closing price, a volume-weighted average; change compares it with the previous close. These are delayed figures, not live prices.</p>
        <p>Price changes and the 52-week range use stored closing prices and exclude dividends. Thin trade means under 5,000 shares or under GHS 20,000 changed hands. Related stories are StatsGH articles linked to this company.</p>
      </Methodology>
    </PageShell>
  );
};

export default GseStock;
