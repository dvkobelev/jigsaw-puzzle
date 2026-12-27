import type { Group } from "../board/workspace";

type Position = { x: number; y: number };

// Find groups that cover another group in paint order. The nominal tile
// rectangles are enough to detect meaningful overlap, without treating
// neighbouring tabs as stacked pieces or testing paths on each camera frame.
export function overlappingGroups(
  groups: Group[],
  tiles: Position[],
  width: number,
  height: number,
): Set<Group> {
  const cells = new Map<string, Position[]>();
  const result = new Set<Group>();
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
  for (const group of groups) {
    const positions = group.ids.map((id) => ({
      x: tiles[id].x + group.x,
      y: tiles[id].y + group.y,
    }));
    if (
      !group.locked &&
      positions.some(({ x, y }) => {
        for (const key of keys(x, y))
          if (
            cells
              .get(key)
              ?.some(
                (p) =>
                  Math.abs(p.x - x) < width * 0.92 &&
                  Math.abs(p.y - y) < height * 0.92,
              )
          )
            return true;
        return false;
      })
    )
      result.add(group);
    // Insert after checking so the parts of one group never shade each other.
    for (const p of positions)
      for (const key of keys(p.x, p.y)) {
        const cell = cells.get(key);
        if (cell) cell.push(p);
        else cells.set(key, [p]);
      }
  }
  return result;
}

export const shadowFadeDuration = 180;

export function shadowOpacity(now: number, start: number) {
  return Math.max(0, Math.min(1, 1 - (now - start) / shadowFadeDuration)) ** 2;
}

// A tiny cached halo is much cheaper than applying shadowBlur to hundreds
// of full-resolution sprites on every pan/zoom. A soft light ambient halo
// keeps the lift visible on dark imagery, with a darker directional shadow.
// The interior is erased, so the same texture can also fade after a snap.
export function createPieceShadow(
  path: Path2D,
  width: number,
  height: number,
  pad: number,
  cellSize: number,
) {
  const canvas = document.createElement("canvas");
  const factor = Math.min(1, 64 / Math.max(width, height));
  canvas.width = Math.max(1, Math.ceil(width * factor));
  canvas.height = Math.max(1, Math.ceil(height * factor));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.translate(pad, pad);
  ctx.fillStyle = "#000";
  ctx.shadowColor = "rgba(255,255,255,0.68)";
  ctx.shadowBlur = Math.max(1, cellSize * factor * 0.1);
  ctx.shadowOffsetX = -cellSize * factor * 0.025;
  ctx.shadowOffsetY = -cellSize * factor * 0.035;
  ctx.fill(path);
  ctx.shadowColor = "rgba(0,0,0,0.86)";
  ctx.shadowBlur = Math.max(1, cellSize * factor * 0.12);
  ctx.shadowOffsetX = cellSize * factor * 0.04;
  ctx.shadowOffsetY = cellSize * factor * 0.07;
  ctx.fill(path);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  ctx.globalCompositeOperation = "destination-out";
  ctx.fill(path);
  return canvas;
}
