// Squarified treemap layout (Bruls, Huizing & van Wijk). Pure function, no dependencies.
export type Rect = { x: number; y: number; w: number; h: number };
export type Placed<T> = Rect & { item: T };

function worst(row: number[], side: number): number {
  const s = row.reduce((a, b) => a + b, 0);
  if (!s || !side) return Infinity;
  const max = Math.max(...row), min = Math.min(...row);
  return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
}

/** Lay out items (with positive values) inside rect so each area is proportional to its value. */
export function squarify<T>(items: T[], value: (t: T) => number, rect: Rect): Placed<T>[] {
  const list = items.map((item) => ({ item, v: Math.max(0, value(item)) })).filter((d) => d.v > 0).sort((a, b) => b.v - a.v);
  const total = list.reduce((a, d) => a + d.v, 0);
  const out: Placed<T>[] = [];
  if (!list.length || rect.w <= 0 || rect.h <= 0 || !total) return out;
  const scale = (rect.w * rect.h) / total;
  const areas = list.map((d) => d.v * scale);
  let { x, y, w, h } = rect;
  let i = 0;
  while (i < list.length) {
    const side = Math.min(w, h);
    const row: number[] = [areas[i]];
    let j = i + 1;
    while (j < list.length && worst([...row, areas[j]], side) <= worst(row, side)) { row.push(areas[j]); j++; }
    const rowSum = row.reduce((a, b) => a + b, 0);
    if (w >= h) {
      const rw = rowSum / h; let cy = y;
      row.forEach((a, k) => { const rh = a / rw; out.push({ x, y: cy, w: rw, h: rh, item: list[i + k].item }); cy += rh; });
      x += rw; w -= rw;
    } else {
      const rh = rowSum / w; let cx = x;
      row.forEach((a, k) => { const rw = a / rh; out.push({ x: cx, y, w: rw, h: rh, item: list[i + k].item }); cx += rw; });
      y += rh; h -= rh;
    }
    i = j;
  }
  return out;
}
