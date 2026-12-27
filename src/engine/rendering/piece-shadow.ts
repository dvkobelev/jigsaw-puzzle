import type { Group } from "../board/workspace";
import type { GeometryVersion } from "../geometry/cut";
import { bevel } from "./bevel";

export type OverlapLayer = "shadow" | "relief";
export type OverlapEffect = "off" | OverlapLayer | "both";

export function validOverlapEffect(value: unknown): OverlapEffect {
  return value === "shadow" || value === "relief" || value === "both"
    ? value
    : "off";
}

type Position = { x: number; y: number };

// Use nominal tile rectangles to exclude adjacent tabs and test stacking
// only on board edits, not during camera movement.
export function overlappingPieces(
  groups: readonly Group[],
  tiles: Position[],
  width: number,
  height: number,
  dropped: WeakSet<Group>,
): Set<number> {
  let last = groups.length - 1;
  while (last > 0 && !dropped.has(groups[last])) last--;
  const result = new Set<number>();
  if (last <= 0) return result;
  const cells = new Map<string, Position[]>();
  function* keys(x: number, y: number) {
    for (
      let row = Math.floor(y / height);
      row < Math.ceil((y + height) / height);
      row++
    )
      for (
        let col = Math.floor(x / width);
        col < Math.ceil((x + width) / width);
        col++
      )
        yield col + ":" + row;
  }
  for (let i = 0; i <= last; i++) {
    const group = groups[i];
    const positions = group.ids.map((id) => ({
      id,
      x: tiles[id].x + group.x,
      y: tiles[id].y + group.y,
    }));
    if (!group.locked && dropped.has(group))
      for (const { id, x, y } of positions)
        for (const key of keys(x, y))
          if (
            cells
              .get(key)
              ?.some(
                (p) =>
                  Math.abs(p.x - x) < width * 0.92 &&
                  Math.abs(p.y - y) < height * 0.92,
              )
          ) {
            result.add(id);
            break;
          }
    // Insert after checking so the parts of one group never shade each other.
    if (i === last) break;
    for (const p of positions)
      for (const key of keys(p.x, p.y)) {
        const cell = cells.get(key);
        if (cell) cell.push(p);
        else cells.set(key, [p]);
      }
  }
  return result;
}

export function createPieceEffect(
  path: Path2D,
  width: number,
  height: number,
  pad: number,
  cellSize: number,
  scale: number,
  mode: OverlapLayer,
  geometry: GeometryVersion,
) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.translate(pad, pad);
  if (mode === "relief") {
    ctx.clip(path);
    bevel(ctx, path, cellSize, pad, geometry, width, height, "source-over", 1.65);
    return canvas;
  }
  ctx.fillStyle = "#000";
  // Canvas blur and offsets are in backing pixels, independent of the transform.
  ctx.shadowColor = "rgba(0,0,0,0.86)";
  ctx.shadowBlur = Math.max(1, cellSize * scale * 0.085);
  ctx.shadowOffsetX = cellSize * scale * 0.04;
  ctx.shadowOffsetY = cellSize * scale * 0.07;
  ctx.fill(path);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  ctx.globalCompositeOperation = "destination-out";
  ctx.fill(path);
  return canvas;
}
