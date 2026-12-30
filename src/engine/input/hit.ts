import { imagePoint } from "../board/pose.ts";
import type { Group } from "../board/workspace";

export const defaultTouchTolerance = 8;
export const defaultMouseTolerance = 3;
export function validMouseTolerance(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(24, Math.round(value)))
    : defaultMouseTolerance;
}
export function validTouchTolerance(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(24, Math.round(value)))
    : defaultTouchTolerance;
}

type Tile = { x: number; y: number; path: Path2D };
type HitContext = Pick<
  CanvasRenderingContext2D,
  | "save"
  | "restore"
  | "lineJoin"
  | "lineCap"
  | "lineWidth"
  | "isPointInPath"
  | "isPointInStroke"
>;

type HitCandidate = { group: Group; path: Path2D; x: number; y: number };

export function pickContours(
  ctx: HitContext,
  candidates: HitCandidate[],
  tolerance: number,
) {
  for (const { group, path, x, y } of candidates) {
    if (ctx.isPointInPath(path, x, y)) return group;
  }
  return nearestContour(ctx, candidates, tolerance);
}

// Exact hits always win, in the same stacking order as the board. Only
// a miss gets a round, contour-based tolerance, not a rectangular hitbox.
export function pickGroup(
  ctx: HitContext,
  groups: Group[],
  tiles: Tile[],
  visible: (group: Group) => boolean,
  x: number,
  y: number,
  w: number,
  h: number,
  pad: number,
  tolerance: number,
) {
  const candidates: HitCandidate[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const group = groups[i];
    if (group.locked || !visible(group)) continue;
    const point = imagePoint(group, x, y);
    for (let j = group.ids.length - 1; j >= 0; j--) {
      const t = tiles[group.ids[j]];
      const a = point.x - t.x,
        b = point.y - t.y;
      if (
        a < -pad - tolerance ||
        a > w + pad + tolerance ||
        b < -pad - tolerance ||
        b > h + pad + tolerance
      )
        continue;
      if (ctx.isPointInPath(t.path, a, b)) return group;
      if (tolerance > 0) candidates.push({ group, path: t.path, x: a, y: b });
    }
  }
  return nearestContour(ctx, candidates, tolerance);
}

function nearestContour(
  ctx: HitContext,
  candidates: HitCandidate[],
  tolerance: number,
) {
  if (tolerance <= 0 || !candidates.length) return undefined;
  let nearest: Group | undefined,
    best = tolerance;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  try {
    for (const candidate of candidates) {
      const { group, path, x, y } = candidate;
      ctx.lineWidth = 2 * best;
      if (!ctx.isPointInStroke(path, x, y)) continue;
      // Binary search the distance to the contour, accurate to < 1/64
      // of the tolerance, keeping the topmost piece for practical ties.
      let lo = 0,
        hi = best;
      for (let step = 0; step < 6; step++) {
        const mid = (lo + hi) / 2;
        ctx.lineWidth = 2 * mid;
        if (ctx.isPointInStroke(path, x, y)) hi = mid;
        else lo = mid;
      }
      if (!nearest || hi < best - tolerance / 64) {
        nearest = group;
        best = hi;
      }
    }
  } finally {
    ctx.restore();
  }
  return nearest;
}
