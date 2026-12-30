export type PocketPosition = "bottom" | "right";
export type PocketMode = PocketPosition | "auto";
export const pocketSlot = 92;
export const defaultPocketWidth = 200;

export function validPocketMode(value: unknown): PocketMode {
  return value === "bottom" || value === "right" ? value : "auto";
}
export function resolvePocketPosition(
  mode: PocketMode,
  width: number,
  height: number,
): PocketPosition {
  if (mode !== "auto") return mode;
  // Wide viewports benefit from a side pocket, including landscape phones.
  return width / height >= 1.3 ? "right" : "bottom";
}
export function validPocketWidth(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(100, Math.min(500, Math.round(value)))
    : defaultPocketWidth;
}
export function maxPocketWidth(viewportWidth: number) {
  return Math.max(100, Math.min(500, Math.floor(viewportWidth * 0.45)));
}

export const defaultPocketSize = 100;
// The previous 110% is the new neutral size.
export const pocketBaseScale = 1.1;
export const defaultPocketZoom = 1;
export function validPocketZoom(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0.6, Math.min(2.5, Math.round(value * 20) / 20))
    : defaultPocketZoom;
}
export function effectivePocketScale(
  size: number,
  pieceCount: number,
  zoom = defaultPocketZoom,
) {
  // Stable for the whole party; neither camera zoom nor the number of
  // pieces remaining in the pocket affects the logarithmic interpolation.
  const progress = Math.max(
    0,
    Math.min(1, Math.log(300 / Math.max(1, pieceCount)) / Math.log(300 / 24)),
  );
  return (
    pocketBaseScale *
    (validPocketSize(size) / 100) *
    (1 + 0.5 * progress) *
    validPocketZoom(zoom)
  );
}
export function validPocketSize(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(60, Math.min(150, Math.round(value / 5) * 5))
    : defaultPocketSize;
}
export function pocketMetrics(
  vertical: boolean,
  height: number,
  size: number,
  spriteWidth: number,
  spriteHeight: number,
  maxShapeWidth: number,
  maxShapeHeight: number,
  pieceCount = 300,
  zoom = defaultPocketZoom,
  width = Infinity,
  rotationDiameter = 0,
) {
  const scale = effectivePocketScale(size, pieceCount, zoom);
  // A fixed-width side pocket must always fit at least one full piece.
  const unitPitch = Math.max(
    66,
    maxShapeWidth * Math.min(84 / spriteWidth, 88 / spriteHeight) + 6,
  );
  const factor = Math.min(scale, vertical ? width / unitPitch : height / 70);
  const thumbnailScale = Math.max(
    0,
    Math.min(
      (84 * factor) / spriteWidth,
      (vertical ? 88 * factor : Math.min(102 * factor, height + 4 * factor)) /
        spriteHeight,
      vertical ? Infinity : (height - 4 * factor) / maxShapeHeight,
    ),
  );
  const regular = {
    thumbnailScale,
    pitchX: Math.min(
      vertical ? Math.max(1, Math.floor(width)) : Infinity,
      Math.ceil(
        Math.max(66 * factor, maxShapeWidth * thumbnailScale + 6 * factor),
      ),
    ),
    pitchY: Math.ceil(
      Math.max(66 * factor, maxShapeHeight * thumbnailScale + 6 * factor),
    ),
  };
  if (!rotationDiameter) return regular;

  // Keep the familiar item count. On the side, a square cell of equivalent
  // area preserves density even if the original piece is rectangular.
  // Reserve only the measured rotation disk, not the transparent diagonal.
  const pitch = vertical
    ? Math.min(
        Math.max(1, Math.floor(width)),
        Math.round(Math.sqrt(regular.pitchX * regular.pitchY)),
      )
    : regular.pitchX;
  return {
    pitchX: pitch,
    pitchY: pitch,
    thumbnailScale: Math.max(
      0,
      Math.min(
        thumbnailScale,
        (pitch - 6 * factor) / rotationDiameter,
        vertical ? Infinity : (height - 4 * factor) / rotationDiameter,
      ),
    ),
  };
}

export function pocketLayout(
  position: PocketPosition,
  width: number,
  height: number,
  pitchX = pocketSlot,
  pitchY = pocketSlot,
) {
  const vertical = position === "right";
  const columns = vertical ? Math.max(1, Math.floor(width / pitchX)) : 1;
  const cellWidth = vertical ? Math.min(width, pitchX) : pitchX;
  return {
    vertical,
    columns,
    cellWidth,
    cellHeight: vertical ? pitchY : height,
    gridLeft: vertical ? (width - columns * cellWidth) / 2 : 0,
    pitch: vertical ? pitchY : pitchX,
    length: vertical ? height : width,
  };
}
export type PocketLayout = ReturnType<typeof pocketLayout>;

export function clampPocketScroll(
  layout: PocketLayout,
  count: number,
  scroll: number,
) {
  return Math.max(
    0,
    Math.min(
      Math.max(
        0,
        Math.ceil(count / layout.columns) * layout.pitch - layout.length,
      ),
      scroll,
    ),
  );
}
export function firstPocketIndex(layout: PocketLayout, scroll: number) {
  return Math.floor(scroll / layout.pitch) * layout.columns;
}
// Restore the row containing a saved tile, regardless of pocket orientation,
// thumbnail size, or the number of columns. A missing tile starts at zero.
export function pocketScrollForIndex(
  layout: PocketLayout,
  count: number,
  index: number,
) {
  return clampPocketScroll(
    layout,
    count,
    index >= 0 && index < count
      ? Math.floor(index / layout.columns) * layout.pitch
      : 0,
  );
}
export function reflowPocketScroll(
  previous: PocketLayout,
  next: PocketLayout,
  scroll: number,
  count: number,
) {
  if (
    previous.vertical !== next.vertical ||
    previous.columns !== next.columns ||
    previous.pitch !== next.pitch
  ) {
    // Keep the first visible piece in or near the first visible row.
    scroll =
      Math.floor(firstPocketIndex(previous, scroll) / next.columns) *
        next.pitch +
      ((scroll % previous.pitch) / previous.pitch) * next.pitch;
  }
  return clampPocketScroll(next, count, scroll);
}
export function pocketCell(
  layout: PocketLayout,
  index: number,
  scroll: number,
) {
  return layout.vertical
    ? {
        x: layout.gridLeft + (index % layout.columns) * layout.cellWidth,
        y: Math.floor(index / layout.columns) * layout.pitch - scroll,
      }
    : { x: index * layout.pitch - scroll, y: 0 };
}
export function pocketIndexAt(
  layout: PocketLayout,
  x: number,
  y: number,
  scroll: number,
) {
  if (layout.vertical) {
    const column = Math.floor((x - layout.gridLeft) / layout.cellWidth);
    return column >= 0 && column < layout.columns
      ? Math.floor((y + scroll) / layout.pitch) * layout.columns + column
      : -1;
  }
  return Math.floor((x + scroll) / layout.pitch);
}
// Pointer capture keeps reporting coordinates beyond the viewport. The
// outward edge of a pocket is not an exit back onto the playing field.
export function isPocketDrop(
  vertical: boolean,
  rect:
    { left: number; top: number; width: number; height: number } | undefined,
  x: number,
  y: number,
) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  const outward = vertical ? x - rect.left : y - rect.top;
  const along = vertical ? y - rect.top : x - rect.left;
  const depth = vertical ? rect.width : rect.height;
  const length = vertical ? rect.height : rect.width;
  // Beyond the external edge, even a diagonal overshoot is a pocket drop.
  // The insertion helper clamps the selection to the nearest visible cell.
  return outward >= depth || (outward >= 0 && along >= 0 && along <= length);
}

// A drop on safe-area padding or the side pocket's grid margin still maps
// to the nearest visible cell. The empty cells after the list append instead.
export function pocketInsertionIndex(
  layout: PocketLayout,
  x: number,
  y: number,
  scroll: number,
  count: number,
) {
  const along = Math.max(
    0,
    Math.min(layout.length - 0.001, layout.vertical ? y : x),
  );
  const row = Math.floor((along + scroll) / layout.pitch);
  const column = layout.vertical
    ? Math.max(
        0,
        Math.min(
          layout.columns - 1,
          Math.floor((x - layout.gridLeft) / layout.cellWidth),
        ),
      )
    : 0;
  return Math.max(0, Math.min(count, row * layout.columns + column));
}

export function pocketGestureAxes(vertical: boolean, dx: number, dy: number) {
  return vertical ? { along: dy, outward: dx } : { along: dx, outward: dy };
}

// Scroll speed is measured in CSS pixels/ms, independent of DPR and layout.
export const pocketVelocityWindow = 100;
const pocketFlingMaxSpeed = 10;
const pocketFlingDecayMs = 360;
export type PocketScrollSample = { scroll: number; time: number };

export function pocketReleaseVelocity(
  samples: readonly PocketScrollSample[],
  releasedAt: number,
) {
  const last = samples.at(-1);
  if (
    !last ||
    !Number.isFinite(last.time) ||
    !Number.isFinite(releasedAt) ||
    releasedAt - last.time > 80
  )
    return 0;
  let first = last;
  let direction = 0;
  // A last-moment change of direction should never fling the old way.
  for (let i = samples.length - 2; i >= 0; i--) {
    const sample = samples[i];
    if (last.time - sample.time > pocketVelocityWindow) break;
    const sign = Math.sign(first.scroll - sample.scroll);
    if (sign && direction && sign !== direction) break;
    direction ||= sign;
    first = sample;
  }
  if (last.time - first.time < 8) return 0;
  const velocity =
    (last.scroll - first.scroll) / Math.max(8, releasedAt - first.time);
  const speed = Math.abs(velocity);
  if (speed < 0.12) return 0;
  // Slow swipes remain precise; a quick flick travels much farther through
  // a large pocket. Cap the boost to keep even very fast gestures bounded.
  const boosted = speed * (1 + Math.min(1.5, Math.max(0, speed - 1) * 0.5));
  return Math.sign(velocity) * Math.min(pocketFlingMaxSpeed, boosted);
}

// Integrate exponential friction exactly, so distance is frame-rate independent.
export function pocketFlingStep(velocity: number, elapsed: number) {
  const decay = Math.exp(-elapsed / pocketFlingDecayMs);
  const next = velocity * decay;
  return {
    delta: velocity * pocketFlingDecayMs * (1 - decay),
    velocity: Math.abs(next) < 0.04 ? 0 : next,
  };
}

// A short, interruptible FLIP-style reflow. Offsets are relative to the
// destination cell, so scroll stays immediate while pieces are settling.
export const pocketMotionDuration = 180;
export type PocketMotion = { x: number; y: number; alpha: number };
export function pocketMotionAt(
  motion: PocketMotion | undefined,
  remaining: number,
): PocketMotion {
  return motion
    ? {
        x: motion.x * remaining,
        y: motion.y * remaining,
        alpha: 1 - (1 - motion.alpha) * remaining,
      }
    : { x: 0, y: 0, alpha: 1 };
}
export function reflowPocketMotion<T>(
  previous: T[],
  next: T[],
  layout: PocketLayout,
  beforeScroll: number,
  afterScroll: number,
  running: ReadonlyMap<T, PocketMotion>,
  remaining: number,
) {
  const previousIndices = new Map(previous.map((item, index) => [item, index]));
  const motion = new Map<T, PocketMotion>();
  next.forEach((item, index) => {
    const oldIndex = previousIndices.get(item);
    if (oldIndex === undefined) {
      motion.set(item, { x: 0, y: 0, alpha: 0 });
      return;
    }
    const before = pocketCell(layout, oldIndex, beforeScroll);
    const after = pocketCell(layout, index, afterScroll);
    const current = pocketMotionAt(running.get(item), remaining);
    const x = before.x + current.x - after.x;
    const y = before.y + current.y - after.y;
    // Filtering hundreds of items must not cause a parade of pieces flying
    // through the visible strip. Distant pieces fade into their new cells.
    if (Math.abs(layout.vertical ? y : x) > layout.length * 1.5) {
      motion.set(item, { x: 0, y: 0, alpha: 0 });
    } else if (x || y || current.alpha < 1) {
      motion.set(item, { x, y, alpha: current.alpha });
    }
  });
  return motion;
}
