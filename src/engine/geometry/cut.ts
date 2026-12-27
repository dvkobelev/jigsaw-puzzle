import Manufacturer from "headbreaker/src/manufacturer";
import { flipflop } from "headbreaker/src/sequence";
import { profiles } from "./profiles";

type Point = [number, number];
export type GeometryVersion = 1 | 2 | 3 | 4;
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
  geometry: GeometryVersion = 4,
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
    if (geometry === 4) {
      const profile = profiles[Math.floor(random() * profiles.length)];
      const mirrored = random() < 0.5;
      const scale = 1 + vary(0.04);
      // Preserve authored cubic controls, with a small height variation.
      // Perpendicular depth stays proportional to the shorter cell side.
      const points: Point[] = profile.map(([x, y]) => {
        const t = mirrored ? 1 - x : x;
        const k = (sign * y * u * scale) / length;
        return [a[0] + t * dx - dy * k, a[1] + t * dy + dx * k];
      });
      if (mirrored) points.reverse();
      points[0] = a;
      points[points.length - 1] = b;
      return points;
    }
    if (geometry >= 2) {
      // A smoothly bowed shoulder leads into a broad neck and a rounded head.
      // All shape dimensions are based on the shorter side, so elongated pieces
      // retain usable joints. Adjacent pieces use the exact same reversed curve.
      const center = 0.5 + vary(0.04);
      // Three non-overlapping width ranges; the neck follows the head width.
      // Version 2 uses the old random sequence, preserving saved cuts exactly.
      const family = geometry === 3 ? Math.floor(random() * 3) : -1;
      const neck =
        family < 0
          ? 0.104 + vary(0.012)
          : [0.066, 0.093, 0.116][family] + vary(0.007);
      const head =
        family < 0
          ? 0.174 + vary(0.017)
          : [0.113, 0.155, 0.193][family] + vary(0.009);
      const shoulder = -0.075 + vary(0.022);
      const depth = 0.292 + vary(0.022);
      const lean = geometry === 2 ? vary(0.025) : 0.035 + random() * 0.016;
      const leftBow = shoulder + vary(0.024),
        rightBow = shoulder + vary(0.024);
      const leftEndSlope = vary(0.036),
        rightEndSlope = vary(0.036);
      const halfHeight = depth * 0.59;
      const leftHeight =
        geometry === 2 ? halfHeight : depth * (0.51 + vary(0.035));
      const rightHeight =
        geometry === 2 ? halfHeight : depth * (0.65 + vary(0.035));
      const asymmetry = geometry === 2 ? 0 : 0.008 + random() * 0.009;
      const leftHead = head + asymmetry,
        rightHead = head - asymmetry;
      const mirrored = geometry === 3 && random() < 0.5;
      const neckHandle = geometry === 2 ? 0.065 : neck * 0.62;
      const pt = (t: number, d: number): Point => {
        if (mirrored) t = 1 - t;
        const k = (sign * d * u) / length;
        return [a[0] + t * dx - dy * k, a[1] + t * dy + dx * k];
      };
      const local = (x: number, y: number) =>
        pt(center + (x * u) / length, shoulder + y);
      // Tangents agree at every join. The two outer segments form continuously
      // curved shoulders, with no rectangular step at the base of the tab.
      const points: Point[] = [
        mirrored ? b : a,
        pt(0.13, leftEndSlope),
        pt(center - ((neck + 0.14) * u) / length, leftBow),
        local(-neck, 0),
        local(
          -neck + neckHandle,
          (shoulder - leftBow) * (geometry === 2 ? 0.46 : neckHandle / 0.14),
        ),
        local(lean - leftHead, leftHeight - 0.085),
        local(lean - leftHead, leftHeight),
        local(lean - leftHead, leftHeight + 0.09),
        local(lean - leftHead * 0.55, depth),
        local(lean, depth),
        local(lean + rightHead * 0.55, depth),
        local(lean + rightHead, rightHeight + 0.09),
        local(lean + rightHead, rightHeight),
        local(lean + rightHead, rightHeight - 0.085),
        local(
          neck - neckHandle,
          (shoulder - rightBow) * (geometry === 2 ? 0.46 : neckHandle / 0.14),
        ),
        local(neck, 0),
        pt(center + ((neck + 0.14) * u) / length, rightBow),
        pt(0.87, rightEndSlope),
        mirrored ? a : b,
      ];
      return mirrored ? points.reverse() : points;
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
    // The control polygon conservatively encloses each cubic. These bounds
    // let the pocket pack silhouettes without transparent sprite padding.
    const bounds = {
      left: Infinity,
      top: Infinity,
      right: -Infinity,
      bottom: -Infinity,
    };
    function relative([px, py]: Point): Point {
      return [px - x, py - y];
    }
    path.moveTo(...relative(vertices[r][c]));
    function append(points: Point[]) {
      for (const [px, py] of points) {
        bounds.left = Math.min(bounds.left, px - x);
        bounds.right = Math.max(bounds.right, px - x);
        bounds.top = Math.min(bounds.top, py - y);
        bounds.bottom = Math.max(bounds.bottom, py - y);
      }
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
    return { path, x, y, bounds };
  });
}

// Shade only the sliver inside the clip exposed by a shifted silhouette.
// Nested passes give the bevel a soft falloff without per-frame filters.
export function bevel(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  u: number,
  pad: number,
  geometry: GeometryVersion = 4,
  logicalWidth = ctx.canvas.width,
  logicalHeight = ctx.canvas.height,
) {
  const outside = new Path2D(path);
  outside.rect(
    -2 * pad,
    -2 * pad,
    logicalWidth + 2 * pad,
    logicalHeight + 2 * pad,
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
