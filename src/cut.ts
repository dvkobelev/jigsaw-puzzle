import Manufacturer from "headbreaker/src/manufacturer";
import { flipflop } from "headbreaker/src/sequence";

type Point = [number, number];
export type GeometryVersion = 1 | 2;
export const geometryPadding = (version: GeometryVersion) =>
  version === 1 ? 0.33 : 0.38;

// One chain of cubic Béziers per seam. Reversing all points also swaps
// the two control points of every segment for the neighbouring piece.
export function cut(
  cols: number,
  rows: number,
  w: number,
  h: number,
  seed: number,
  geometry: GeometryVersion = 2,
) {
  const u = Math.min(w, h);
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const vary = (amplitude: number) => (random() * 2 - 1) * amplitude;
  const factory = new Manufacturer();
  factory.withDimensions(cols, rows);
  factory.withInsertsGenerator(flipflop);
  const pieces = factory.build().pieces;
  const vertices = Array.from({ length: rows + 1 }, (_, r) =>
    Array.from({ length: cols + 1 }, (_, c): Point => [
      c * w + (c && c < cols ? vary(geometry === 1 ? 0.04 : 0.052) * u : 0),
      r * h + (r && r < rows ? vary(geometry === 1 ? 0.04 : 0.052) * u : 0),
    ]),
  );
  function seam(
    a: Point,
    b: Point,
    edge: (typeof pieces)[number]["right"],
  ): Point[] {
    if (edge.isNone()) return [a, b];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      length = Math.hypot(dx, dy);
    const sign = (edge.isTab() ? 1 : -1) * (random() < 0.5 ? 1 : -1);
    if (geometry === 2) {
      // A smoothly bowed shoulder leads into a broad neck and a rounded head.
      // All shape dimensions are based on the shorter side, so elongated pieces
      // retain usable joints. Adjacent pieces use the exact same reversed curve.
      const center = 0.5 + vary(0.04);
      const neck = 0.104 + vary(0.012);
      const head = 0.174 + vary(0.017);
      const shoulder = -0.075 + vary(0.022);
      const depth = 0.292 + vary(0.022);
      const lean = vary(0.025);
      const leftBow = shoulder + vary(0.024),
        rightBow = shoulder + vary(0.024);
      const leftEndSlope = vary(0.036),
        rightEndSlope = vary(0.036);
      const halfHeight = depth * 0.59;
      const pt = (t: number, d: number): Point => {
        const k = (sign * d * u) / length;
        return [a[0] + t * dx - dy * k, a[1] + t * dy + dx * k];
      };
      const local = (x: number, y: number) =>
        pt(center + (x * u) / length, shoulder + y);
      // Tangents agree at every join. The two outer segments form continuously
      // curved shoulders, with no rectangular step at the base of the tab.
      return [
        a,
        pt(0.13, leftEndSlope),
        pt(center - ((neck + 0.14) * u) / length, leftBow),
        local(-neck, 0),
        local(-neck + 0.065, (shoulder - leftBow) * 0.46),
        local(lean - head, halfHeight - 0.085),
        local(lean - head, halfHeight),
        local(lean - head, halfHeight + 0.09),
        local(lean - head * 0.55, depth),
        local(lean, depth),
        local(lean + head * 0.55, depth),
        local(lean + head, halfHeight + 0.09),
        local(lean + head, halfHeight),
        local(lean + head, halfHeight - 0.085),
        local(neck - 0.065, (shoulder - rightBow) * 0.46),
        local(neck, 0),
        pt(center + ((neck + 0.14) * u) / length, rightBow),
        pt(0.87, rightEndSlope),
        b,
      ];
    }
    const center = 0.5 + vary(0.072),
      bow = vary(0.053);
    const radius = 0.126 + vary(0.018),
      neck = 0.075 + vary(0.014),
      depth = 0.195 + vary(0.023),
      lean = vary(0.036);
    function pt(t: number, d: number): Point {
      const k = (sign * d * u) / length;
      return [a[0] + t * dx - dy * k, a[1] + t * dy + dx * k];
    }
    const local = (x: number, y: number) =>
      pt(center + (x * u) / length, bow + y);
    const left = bow + vary(0.055),
      right = bow + vary(0.055);
    const mid = depth * 0.57;
    return [
      a,
      pt(0.15, left),
      local(-neck - 0.09, 0),
      local(-neck, 0),
      local(-neck + 0.062, 0),
      local(lean - radius, mid * 0.56),
      local(lean - radius, mid),
      local(lean - radius, depth * 1.14),
      local(lean + radius, depth * 1.14),
      local(lean + radius, mid),
      local(lean + radius, mid * 0.56),
      local(neck - 0.062, 0),
      local(neck, 0),
      local(neck + 0.09, 0),
      pt(0.85, right),
      b,
    ];
  }
  const horizontal = vertices.map((row, r) =>
    row
      .slice(0, cols)
      .map((a, c) =>
        seam(a, row[c + 1], r ? pieces[(r - 1) * cols + c].down : pieces[c].up),
      ),
  );
  const vertical = vertices
    .slice(0, rows)
    .map((row, r) =>
      row.map((a, c) =>
        seam(
          a,
          vertices[r + 1][c],
          c ? pieces[r * cols + c - 1].right : pieces[r * cols].left,
        ),
      ),
    );
  return pieces.map((_, i) => {
    const c = i % cols,
      r = Math.floor(i / cols),
      x = c * w,
      y = r * h;
    const path = new Path2D();
    function relative([px, py]: Point): Point {
      return [px - x, py - y];
    }
    path.moveTo(...relative(vertices[r][c]));
    function append(points: Point[]) {
      if (points.length === 2) path.lineTo(...relative(points[1]));
      for (let j = 1; j + 2 < points.length; j += 3)
        path.bezierCurveTo(
          ...relative(points[j]),
          ...relative(points[j + 1]),
          ...relative(points[j + 2]),
        );
    }
    append(horizontal[r][c]);
    append(vertical[r][c + 1]);
    append(horizontal[r + 1][c].slice().reverse());
    append(vertical[r][c].slice().reverse());
    path.closePath();
    return { path, x, y };
  });
}

// Shade only the sliver inside the clip exposed by a shifted silhouette.
// Nested passes give the bevel a soft falloff without per-frame filters.
export function bevel(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  u: number,
  pad: number,
  geometry: GeometryVersion = 2,
) {
  const outside = new Path2D(path);
  outside.rect(
    -2 * pad,
    -2 * pad,
    ctx.canvas.width + 2 * pad,
    ctx.canvas.height + 2 * pad,
  );
  ctx.globalCompositeOperation = "source-atop";
  for (const direction of [1, -1]) {
    ctx.fillStyle = direction === 1 ? "white" : "#111825";
    const passes =
      geometry === 1
        ? [
            [0.016, 0.055],
            [0.01, 0.08],
            [0.005, 0.13],
          ]
        : [
            [0.026, 0.065],
            [0.017, 0.09],
            [0.01, 0.13],
            [0.004, 0.17],
          ];
    for (const [width, opacity] of passes) {
      const offset = direction * width * u;
      ctx.save();
      ctx.translate(offset, offset);
      ctx.globalAlpha = opacity;
      ctx.fill(outside, "evenodd");
      ctx.restore();
    }
  }
}
