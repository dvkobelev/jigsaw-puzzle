export type Point = { x: number; y: number };
export type Camera = Point & { scale: number };
export type Viewport = { width: number; height: number; ratio: number };

// Preserve the world point at the viewport centre and CSS-pixel zoom,
// including when moving the window between displays with different DPRs.
export function resizeCamera(
  camera: Camera,
  old: Viewport,
  next: Viewport,
): Camera {
  const ratio = next.ratio / old.ratio;
  return {
    scale: camera.scale * ratio,
    x: next.width / 2 + (camera.x - old.width / 2) * ratio,
    y: next.height / 2 + (camera.y - old.height / 2) * ratio,
  };
}

// A pinch moves its centre as well as changing the scale.
export function transformCamera(
  camera: Camera,
  from: Point,
  to: Point,
  scale: number,
): Camera {
  const factor = scale / camera.scale;
  return {
    scale,
    x: to.x + (camera.x - from.x) * factor,
    y: to.y + (camera.y - from.y) * factor,
  };
}

export function pinch(a: Point, b: Point) {
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}
