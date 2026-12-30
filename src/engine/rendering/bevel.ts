import { rotatePoint } from "../board/pose.ts";
import type { GeometryVersion } from "../geometry/cut";

// Shade only the sliver inside the clip exposed by a shifted silhouette.
// Nested passes give the bevel a soft falloff without per-frame filters.
export function bevel(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  u: number,
  pad: number,
  geometry: GeometryVersion,
  logicalWidth: number,
  logicalHeight: number,
  composite: GlobalCompositeOperation = "source-atop",
  strength = 1,
  angle = 0,
) {
  const outside = new Path2D(path);
  outside.rect(
    -2 * pad,
    -2 * pad,
    logicalWidth + 2 * pad,
    logicalHeight + 2 * pad,
  );
  ctx.globalCompositeOperation = composite;
  // Express the screen-space light direction in the piece's local axes.
  const light = rotatePoint(1, 1, -angle);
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
      const offset = direction * width * u * strength;
      ctx.save();
      ctx.translate(offset * light.x, offset * light.y);
      ctx.globalAlpha = opacity * strength;
      ctx.fill(outside, "evenodd");
      ctx.restore();
    }
  }
}
