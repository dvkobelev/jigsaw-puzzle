export type Grid = { cols: number; rows: number; count: number; value: string };
const targets = [4, 6, 12, 24, 48, 100, 200, 300, 500, 700, 800, 1000];
export function gridsFor(width: number, height: number): Grid[] {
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
  const result = new Map<string, Grid>();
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
    result.set(value, { cols, rows, count: best.n, value });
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
