export type Grid = { cols: number; rows: number; count: number; value: string };
const targets = [
  4, 6, 12, 24, 35, 48, 100, 200, 300, 500, 700, 800, 1000,
] as const;
export type GridOption = Grid & { target: (typeof targets)[number] };
export function gridsFor(width: number, height: number): GridOption[] {
  const transpose = height > width;
  const long = Math.max(width, height),
    short = Math.min(width, height);
  const candidates: { c: number; r: number; n: number; shape: number }[] = [];
  for (let c = 1; c <= Math.min(1000, long); c++) {
    for (let r = 1; r <= Math.min(Math.floor(1000 / c), short, c); r++) {
      if (c * r === 1 && long > 1) continue;
      candidates.push({
        c,
        r,
        n: c * r,
        shape: Math.abs(Math.log(long / c / (short / r))),
      });
    }
  }
  const result = new Map<string, GridOption>();
  for (const target of targets) {
    let best = candidates[0],
      score = Infinity;
    for (const entry of candidates) {
      const cost = 1.5 * Math.abs(Math.log(entry.n / target)) + entry.shape;
      if (cost < score) {
        score = cost;
        best = entry;
      }
    }
    const cols = transpose ? best.r : best.c,
      rows = transpose ? best.c : best.r;
    const value = cols + "×" + rows;
    // A very small image may yield the same grid for several presets.
    // Use the closest preset for its color, rather than a later duplicate.
    const previous = result.get(value);
    if (
      !previous ||
      Math.abs(target - best.n) < Math.abs(previous.target - best.n)
    )
      result.set(value, { cols, rows, count: best.n, value, target });
  }
  return [...result.values()].sort((a, b) => a.count - b.count);
}
export function nearestGrid(grids: Grid[], count: number) {
  return grids.reduce(
    (best, g) =>
      Math.abs(g.count - count) < Math.abs(best.count - count) ? g : best,
    grids[0],
  );
}

// Soft, directional bevel between cells, with no solid contour.
// Keep the effect narrow and fade it when the cells become very small.
export function paintGridRelief(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cols: number,
  rows: number,
) {
  ctx.save();
  for (const vertical of [true, false]) {
    const count = vertical ? cols : rows;
    if (count < 2) continue;
    const spacing = (vertical ? width : height) / count;
    const band = Math.min(5, spacing * 0.3);
    const half = band / 2;
    ctx.globalAlpha = Math.min(1, spacing / 8);
    for (let i = 1; i < count; i++) {
      const start = i * spacing - half;
      const end = start + band;
      const gradient = vertical
        ? ctx.createLinearGradient(start, 0, end, 0)
        : ctx.createLinearGradient(0, start, 0, end);
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(0.34, "rgba(0,0,0,0.34)");
      gradient.addColorStop(0.68, "rgba(255,255,255,0.30)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      if (vertical) ctx.fillRect(start, 0, band, height);
      else ctx.fillRect(0, start, width, band);
    }
  }
  ctx.restore();
}
