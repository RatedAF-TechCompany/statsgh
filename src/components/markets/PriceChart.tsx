"use client";
// Price-history chart with range buttons and volume bars. Plain SVG (no chart library), so it is
// light and draws on the first render. Ranges are counted back from the latest stored session.
import { useMemo, useState } from "react";
import { fmtNum, fmtPct, fmtInt, tone } from "@/lib/gseDashboard";

export type Pt = { date: string; value: number; volume?: number | null };
const RANGES = [["1M", 31], ["3M", 92], ["6M", 183], ["YTD", 0], ["1Y", 366], ["All", -1]] as const;
type R = (typeof RANGES)[number][0];
const W = 720, H = 220, VH = 44;
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function PriceChart({ data, unit = "GHS", dp = 2, initial = "1Y", label }: { data: Pt[]; unit?: string; dp?: number; initial?: R; label: string }) {
  const [range, setRange] = useState<R>(initial);
  const [hover, setHover] = useState<number | null>(null);
  const pts = useMemo(() => {
    if (!data.length) return [];
    const last = data[data.length - 1].date;
    const spec = RANGES.find((r) => r[0] === range)![1];
    let from = "";
    if (spec === 0) from = last.slice(0, 4) + "-01-01";
    else if (spec > 0) from = new Date(Date.parse(last + "T00:00:00Z") - spec * 864e5).toISOString().slice(0, 10);
    // keep the session before the window so the range change is measured from a real close
    const i0 = from ? Math.max(0, data.findIndex((p) => p.date >= from) - (spec === 0 ? 1 : 0)) : 0;
    return data.slice(i0 < 0 ? 0 : i0);
  }, [data, range]);

  if (data.length < 2) return <p className="font-ui text-[13px] text-[#5B5B5B]">Not enough stored sessions to draw a chart yet.</p>;
  const vals = pts.map((p) => p.value);
  const min = Math.min(...vals), max = Math.max(...vals), pad = (max - min) * 0.08 || max * 0.02 || 1;
  const lo = min - pad, hi = max + pad;
  const x = (i: number) => (pts.length < 2 ? 0 : (i / (pts.length - 1)) * W);
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const line = pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.value).toFixed(1)).join(" ");
  const area = line + " L" + W + " " + H + " L0 " + H + " Z";
  const first = pts[0], lastP = pts[pts.length - 1];
  const move = first ? ((lastP.value - first.value) / first.value) * 100 : null;
  const col = move == null || move === 0 ? "#5B5B5B" : move > 0 ? "#1B7A3D" : "#B30E08";
  const vmax = Math.max(1, ...pts.map((p) => p.volume ?? 0));
  const hasVol = pts.some((p) => (p.volume ?? 0) > 0);
  const ticks = [hi - pad, (hi + lo) / 2, lo + pad];
  const h = hover != null ? pts[hover] : null;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1));
    setHover(Math.max(0, Math.min(pts.length - 1, i)));
  };

  return (
    <figure className="w-full" aria-label={label}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div role="tablist" aria-label="Chart range" className="flex gap-1 font-ui text-[12px]">
          {RANGES.map(([r]) => (
            <button key={r} role="tab" aria-selected={range === r} onClick={() => setRange(r)}
              className={"px-2.5 py-1 border " + (range === r ? "bg-[#121212] text-white border-[#121212]" : "border-[#D9D9D9] text-[#121212] hover:border-[#121212]")}>{r}</button>
          ))}
        </div>
        <p className="font-ui text-[12px] text-[#5B5B5B]">
          {h ? <>{day(h.date)}: <b className="text-[#121212]">{unit} {fmtNum(h.value, dp)}</b>{h.volume != null && <> · {fmtInt(h.volume)} shares</>}</>
             : <>{day(first.date)} to {day(lastP.date)}: <b className={tone(move)}>{fmtPct(move)}</b></>}
        </p>
      </div>
      <div className="relative select-none touch-pan-y" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <svg viewBox={"0 0 " + W + " " + (H + (hasVol ? VH + 6 : 0))} preserveAspectRatio="none" className="w-full h-[240px] md:h-[280px] block" role="img"
          aria-label={label + ", " + day(first.date) + " to " + day(lastP.date) + ", " + fmtPct(move)}>
          {ticks.map((t, i) => <line key={i} x1={0} x2={W} y1={y(t)} y2={y(t)} stroke="#EDEDED" vectorEffect="non-scaling-stroke" />)}
          <path d={area} fill={col} opacity={0.07} />
          <path d={line} fill="none" stroke={col} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {hasVol && pts.map((p, i) => {
            const bh = ((p.volume ?? 0) / vmax) * VH;
            return <rect key={p.date} x={x(i) - W / pts.length / 2} y={H + 6 + VH - bh} width={Math.max(0.6, (W / pts.length) * 0.7)} height={bh} fill={hover === i ? "#121212" : "#CFCFCF"} />;
          })}
          {h && <line x1={x(hover!)} x2={x(hover!)} y1={0} y2={H} stroke="#121212" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
          {h && <circle cx={x(hover!)} cy={y(h.value)} r={3.5} fill={col} vectorEffect="non-scaling-stroke" />}
        </svg>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex flex-col justify-between py-0 font-ui text-[10px] text-[#757575]" style={{ height: "calc(" + (H / (H + (hasVol ? VH + 6 : 0))) * 100 + "%)" }}>
          {ticks.map((t, i) => <span key={i} className="bg-white/80 px-1">{fmtNum(t, dp)}</span>)}
        </div>
      </div>
      {hasVol && <p className="font-ui text-[10px] text-[#757575] mt-1">Grey bars: shares traded each session.</p>}
    </figure>
  );
}
