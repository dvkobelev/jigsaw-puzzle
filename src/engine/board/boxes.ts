import type { Point } from "../camera/camera";
import type { Group } from "./workspace";

export type BoxRect = Point & { width: number; height: number };
export type SortingBox = BoxRect & { id: string };
export type Bounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
export const boxLimit = 32;
export const boxHoldDuration = 700;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
export const contains = (rect: BoxRect, point: Point) =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height;

export function groupBounds(
  group: Group,
  cols: number,
  w: number,
  h: number,
  marginX = 0,
  marginY = marginX,
): Bounds {
  const result = {
    left: Infinity,
    top: Infinity,
    right: -Infinity,
    bottom: -Infinity,
  };
  for (const id of group.ids) {
    const x = group.x + (id % cols) * w,
      y = group.y + Math.floor(id / cols) * h;
    result.left = Math.min(result.left, x - marginX);
    result.top = Math.min(result.top, y - marginY);
    result.right = Math.max(result.right, x + w + marginX);
    result.bottom = Math.max(result.bottom, y + h + marginY);
  }
  return result;
}
export function center(bounds: Bounds): Point {
  return {
    x: (bounds.left + bounds.right) / 2,
    y: (bounds.top + bounds.bottom) / 2,
  };
}
export function boxBounds(rect: BoxRect): Bounds {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}
export function unionBounds(a: Bounds, b: Bounds): Bounds {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  };
}
export function clampBox(rect: BoxRect, bounds: Bounds): BoxRect {
  const width = Math.min(
    bounds.right - bounds.left,
    Math.max(1e-6, rect.width),
  );
  const height = Math.min(
    bounds.bottom - bounds.top,
    Math.max(1e-6, rect.height),
  );
  return {
    x: clamp(rect.x, bounds.left, bounds.right - width),
    y: clamp(rect.y, bounds.top, bounds.bottom - height),
    width,
    height,
  };
}
export function drawnBox(
  start: Point,
  end: Point,
  minimum: number,
  bounds: Bounds,
): BoxRect {
  return clampBox(
    {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.max(minimum, Math.abs(end.x - start.x)),
      height: Math.max(minimum, Math.abs(end.y - start.y)),
    },
    bounds,
  );
}
export function boxTranslation(
  delta: Point,
  occupied: Bounds,
  workspace: Bounds,
): Point {
  return {
    x: clamp(
      delta.x,
      workspace.left - occupied.left,
      workspace.right - occupied.right,
    ),
    y: clamp(
      delta.y,
      workspace.top - occupied.top,
      workspace.bottom - occupied.bottom,
    ),
  };
}
export function resizeBox(
  rect: BoxRect,
  delta: Point,
  minimum: number,
  workspace: Bounds,
  centers: Point[],
): BoxRect {
  // Shrinking never spills existing members. Growing doesn't sweep in other pieces.
  const minWidth = Math.max(minimum, ...centers.map((p) => p.x - rect.x));
  const minHeight = Math.max(minimum, ...centers.map((p) => p.y - rect.y));
  return {
    ...rect,
    width: Math.min(
      workspace.right - rect.x,
      Math.max(minWidth, rect.width + delta.x),
    ),
    height: Math.min(
      workspace.bottom - rect.y,
      Math.max(minHeight, rect.height + delta.y),
    ),
  };
}
export function boxAt(
  boxes: readonly SortingBox[],
  point: Point,
): SortingBox | undefined {
  for (let i = boxes.length - 1; i >= 0; i--)
    if (contains(boxes[i], point)) return boxes[i];
}
export function restoreBoxes(
  saved: readonly SortingBox[] | undefined,
  groups: Group[],
  workspace: Bounds,
): SortingBox[] {
  const boxes: SortingBox[] = [];
  const ids = new Set<string>();
  for (const box of Array.isArray(saved) ? saved : []) {
    if (
      !box ||
      typeof box.id !== "string" ||
      !box.id ||
      ids.has(box.id) ||
      ![box.x, box.y, box.width, box.height].every(Number.isFinite) ||
      box.width <= 0 ||
      box.height <= 0 ||
      boxes.length >= boxLimit
    )
      continue;
    boxes.push({ id: box.id, ...clampBox(box, workspace) });
    ids.add(box.id);
  }
  for (const g of groups)
    if (g.locked || g.inPocket || !g.boxId || !ids.has(g.boxId)) delete g.boxId;
  return boxes;
}
export function assignBox(
  group: Group,
  boxes: readonly SortingBox[],
  point: Point,
) {
  const box =
    !group.locked && !group.inPocket ? boxAt(boxes, point) : undefined;
  if (box) group.boxId = box.id;
  else delete group.boxId;
}
