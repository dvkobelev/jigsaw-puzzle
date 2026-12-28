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

// Paint one solid, pixel-aligned divider at each internal cell boundary.
// The canvas is sized to the displayed preview, including its device ratio.
export function paintGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cols: number,
  rows: number,
  color: string,
  ratio = 1,
) {
  ctx.save();
  ctx.fillStyle = color;
  for (const vertical of [true, false]) {
    const count = vertical ? cols : rows;
    const spacing = (vertical ? width : height) / count;
    if (count < 2 || spacing < 2) continue;
    // Keep an extremely dense grid from covering the whole image.
    const thickness = Math.min(
      Math.max(1, Math.round(ratio)),
      Math.max(1, Math.floor(spacing / 3)),
    );
    for (let i = 1; i < count; i++) {
      const start = Math.round(i * spacing - thickness / 2);
      if (vertical) ctx.fillRect(start, 0, thickness, height);
      else ctx.fillRect(0, start, width, thickness);
    }
  }
  ctx.restore();
}
