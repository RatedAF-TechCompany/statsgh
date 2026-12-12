// Tiny dependency-free SVG charts for the markets dashboard (server-renderable, no recharts).
type P = { values: (number | null)[]; width?: number; height?: number; className?: string; label?: string };

/** Line sparkline coloured by direction (first vs last point). */
export const Sparkline = ({ values, width = 96, height = 28, className, label }: P) => {
  const v = values.filter((x): x is number => x != null && isFinite(x));
  if (v.length < 2) return <span className="inline-block" style={{ width, height }} aria-hidden />;
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
  const pts = v.map((y, i) => [(i / (v.length - 1)) * (width - 2) + 1, height - 2 - ((y - min) / span) * (height - 4)]);
  const up = v[v.length - 1] >= v[0];
  const col = v[v.length - 1] === v[0] ? "#8A8A8A" : up ? "#1B7A3D" : "#B30E08";
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={"0 0 " + width + " " + height} className={className} role="img" aria-label={label ?? "Trend over the period"}>
      <path d={d} fill="none" stroke={col} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2} fill={col} />
    </svg>
  );
};

/** Bar sparkline; the last bar is highlighted. */
export const Bars = ({ values, width = 120, height = 36, className, label }: P) => {
  const v = values.map((x) => (x == null || !isFinite(x) ? 0 : x));
  if (!v.length) return null;
  const max = Math.max(...v) || 1, w = width / v.length;
  return (
    <svg width={width} height={height} viewBox={"0 0 " + width + " " + height} className={className} role="img" aria-label={label ?? "Bars over the period"}>
      {v.map((y, i) => {
        const h = Math.max(1, (y / max) * (height - 2));
        return <rect key={i} x={i * w + 0.5} y={height - h} width={Math.max(1, w - 1.5)} height={h} fill={i === v.length - 1 ? "#E3120B" : "#C9C9C9"} />;
      })}
    </svg>
  );
};

/** Stacked breadth bar: rose / unchanged / fell / no trades. */
export const BreadthBar = ({ rose, fell, unchanged, none }: { rose: number; fell: number; unchanged: number; none: number }) => {
  const t = rose + fell + unchanged + none || 1;
  const seg = (n: number, c: string, l: string) => n > 0 && <span key={l} title={n + " " + l} style={{ width: (n / t) * 100 + "%", background: c }} className="h-full inline-block" />;
  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-sm bg-[#EFEFEF]" role="img" aria-label={rose + " rose, " + fell + " fell, " + unchanged + " unchanged, " + none + " did not trade"}>
      {seg(rose, "#1B7A3D", "rose")}{seg(unchanged, "#8A8A8A", "unchanged")}{seg(fell, "#B30E08", "fell")}{seg(none, "#DADADA", "no trades")}
    </div>
  );
};
