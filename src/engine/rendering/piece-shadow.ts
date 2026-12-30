import { angleOf, rotatePoint, worldPoint, worldRect } from "../board/pose.ts";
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

type Bounds = { left: number; top: number; right: number; bottom: number };
type Silhouette = {
  x: number;
  y: number;
  bounds: Bounds;
  path: Path2D;
  angle?: number;
};
type CoverageTest = (piece: Silhouette, below: Set<Silhouette>) => boolean;

export function createCoverageTest() {
  const size = 64;
  let context: CanvasRenderingContext2D | undefined;
  const covered: CoverageTest = (piece, below) => {
    if (!context) {
      const canvas = document.createElement("canvas");
      canvas.width = size * 2;
      canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Piece coverage canvas unavailable");
      context = ctx;
    }
    const ctx = context;
    const { left, top, right, bottom } = piece.bounds;
    const sx = size / (right - left),
      sy = size / (bottom - top);
    const underlay = new Path2D();
    const offset = new DOMMatrix();
    for (const lower of below) {
      const angle = lower.angle ?? 0;
      offset.a = offset.d = Math.cos(angle);
      offset.b = Math.sin(angle);
      offset.c = -offset.b;
      offset.e = lower.x - piece.x;
      offset.f = lower.y - piece.y;
      underlay.addPath(lower.path, offset);
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, size * 2, size);
    function paintMask(path: Path2D, x: number) {
      const clip = new Path2D();
      clip.rect(x, 0, size, size);
      ctx.save();
      ctx.clip(clip);
      ctx.setTransform(sx, 0, 0, sy, x - left * sx, -top * sy);
      ctx.fill(path);
      ctx.restore();
    }
    if (piece.angle) {
      const own = new Path2D();
      const c = Math.cos(piece.angle),
        s = Math.sin(piece.angle);
      own.addPath(piece.path, new DOMMatrix([c, s, -s, c, 0, 0]));
      paintMask(own, 0);
    } else paintMask(piece.path, 0);
    paintMask(underlay, size);
    const { data } = ctx.getImageData(0, 0, size * 2, size);
    // Ignore subpixel antialiasing at the edges of the sampled silhouettes.
    for (let row = 0; row < data.length; row += size * 8)
      for (let i = row + 3; i < row + size * 4; i += 4)
        if (data[i] >= 128 && data[i + size * 4] < 128) return false;
    return true;
  };
  return {
    covered,
    release() {
      if (context) context.canvas.width = context.canvas.height = 0;
      context = undefined;
    },
  };
}

export function overlappingPieces(
  groups: readonly Group[],
  tiles: Silhouette[],
  width: number,
  height: number,
  dropped: WeakSet<Group>,
  covered: CoverageTest,
): Set<number> {
  let last = groups.length - 1;
  while (last > 0 && !dropped.has(groups[last])) last--;
  const result = new Set<number>();
  if (last <= 0) return result;
  const cells = new Map<string, Silhouette[]>();
  function* keys({ x, y, bounds }: Silhouette) {
    for (
      let row = Math.floor((y + bounds.top) / height);
      row < Math.ceil((y + bounds.bottom) / height);
      row++
    )
      for (
        let col = Math.floor((x + bounds.left) / width);
        col < Math.ceil((x + bounds.right) / width);
        col++
      )
        yield col + ":" + row;
  }
  for (let i = 0; i <= last; i++) {
    const group = groups[i];
    const positions = group.ids.map((id) => {
      const tile = tiles[id];
      const angle = angleOf(group);
      if (!angle) {
        const x = tile.x + group.x,
          y = tile.y + group.y;
        return {
          id,
          path: tile.path,
          bounds: tile.bounds,
          x,
          y,
          centerX: x + width / 2,
          centerY: y + height / 2,
          angle,
        };
      }
      const origin = worldPoint(group, tile.x, tile.y);
      const middle = worldPoint(group, tile.x + width / 2, tile.y + height / 2);
      const b = tile.bounds;
      const r = worldRect(
        group,
        tile.x + b.left,
        tile.y + b.top,
        b.right - b.left,
        b.bottom - b.top,
      );
      return {
        id,
        path: tile.path,
        ...origin,
        centerX: middle.x,
        centerY: middle.y,
        angle,
        bounds: {
          left: r.x - origin.x,
          top: r.y - origin.y,
          right: r.x + r.width - origin.x,
          bottom: r.y + r.height - origin.y,
        },
      };
    });
    if (!group.locked && dropped.has(group))
      for (const piece of positions) {
        const { centerX, centerY } = piece;
        const centerCell = cells.get(
          Math.floor(centerX / width) + ":" + Math.floor(centerY / height),
        );
        if (
          !centerCell?.some(
            ({ x, y, bounds }) =>
              x + bounds.left <= centerX &&
              centerX <= x + bounds.right &&
              y + bounds.top <= centerY &&
              centerY <= y + bounds.bottom,
          )
        )
          continue;
        const below = new Set<Silhouette>();
        for (const key of keys(piece))
          for (const lower of cells.get(key) ?? []) below.add(lower);
        if (covered(piece, below)) result.add(piece.id);
      }
    // Insert after checking so the parts of one group never shade each other.
    if (i === last) break;
    for (const p of positions)
      for (const key of keys(p)) {
        const cell = cells.get(key);
        if (cell) cell.push(p);
        else cells.set(key, [p]);
      }
  }
  return result;
}

// Reserve enough room for every simultaneously visible layer, rounded to
// a stable bucket so small changes in the viewport do not resize the cache.
export function effectLayerBudget(totalPixels: number, visibleLayers: number) {
  const bucket = 2 ** Math.ceil(Math.log2(Math.max(2, visibleLayers)));
  return Math.max(1, Math.floor(totalPixels / bucket));
}

export function effectRaster(
  width: number,
  height: number,
  scale: number,
  pixelBudget: number,
) {
  const rounded = 2 ** (Math.ceil(2 * Math.log2(scale)) / 2);
  const limit = Math.min(
    Math.max(scale, rounded),
    Math.sqrt(pixelBudget / (width * height)),
    2048 / Math.max(width, height),
  );
  let rasterWidth = Math.max(1, Math.ceil(width * limit));
  let rasterHeight = Math.max(1, Math.ceil(height * limit));
  // Ceiling each axis can exceed the pixel budget, especially on thin
  // images. Clamp the actual dimensions, not just the requested scale.
  if (rasterWidth * rasterHeight > pixelBudget) {
    rasterWidth = Math.max(1, Math.floor(width * limit));
    rasterHeight = Math.max(1, Math.floor(height * limit));
    if (rasterWidth * rasterHeight > pixelBudget) {
      if (rasterWidth >= rasterHeight)
        rasterWidth = Math.max(1, Math.floor(pixelBudget / rasterHeight));
      else rasterHeight = Math.max(1, Math.floor(pixelBudget / rasterWidth));
    }
  }
  return {
    width: rasterWidth,
    height: rasterHeight,
    scale: Math.min(rasterWidth / width, rasterHeight / height),
  };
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
  raster?: { width: number; height: number },
  angle = 0,
) {
  const canvas = document.createElement("canvas");
  canvas.width = raster?.width ?? Math.ceil(width * scale);
  canvas.height = raster?.height ?? Math.ceil(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.translate(pad, pad);
  if (mode === "relief") {
    ctx.clip(path);
    bevel(
      ctx,
      path,
      cellSize,
      pad,
      geometry,
      width,
      height,
      "source-over",
      1.65,
      angle,
    );
    return canvas;
  }
  ctx.fillStyle = "#000";
  // Canvas blur and offsets are in backing pixels, independent of the transform.
  ctx.shadowColor = "rgba(0,0,0,0.86)";
  ctx.shadowBlur = Math.max(1, cellSize * scale * 0.085);
  const shadow = rotatePoint(
    cellSize * scale * 0.04,
    cellSize * scale * 0.07,
    -angle,
  );
  ctx.shadowOffsetX = shadow.x;
  ctx.shadowOffsetY = shadow.y;
  ctx.fill(path);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  ctx.globalCompositeOperation = "destination-out";
  ctx.fill(path);
  return canvas;
}
