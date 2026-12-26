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

export function imageFitScale(width: number, height: number, view: Point) {
  return 0.94 * Math.min(view.x / width, view.y / height);
}

// The overview fits the entire logical workspace, independent of image fit.
export function workspaceFitScale(
  view: Point,
  bounds: { left: number; right: number; top: number; bottom: number },
) {
  return Math.min(
    view.x / (bounds.right - bounds.left),
    view.y / (bounds.bottom - bounds.top),
  );
}

// One initial viewport of free space on each side, in image coordinates.
export function viewportMargins(width: number, height: number, view: Point) {
  const scale = imageFitScale(width, height, view);
  return scale > 0
    ? { x: view.x / scale, y: view.y / scale }
    : { x: width, y: height };
}

export function clampCameraToWorkspace(
  camera: Camera,
  view: Point,
  bounds: { left: number; right: number; top: number; bottom: number },
): Camera {
  function clampAxis(offset: number, size: number, min: number, max: number) {
    const low = size - max * camera.scale,
      high = -min * camera.scale;
    // At overview zoom, centre an axis that fits entirely in the viewport.
    return low > high
      ? (low + high) / 2
      : Math.max(low, Math.min(high, offset));
  }
  return {
    scale: camera.scale,
    x: clampAxis(camera.x, view.x, bounds.left, bounds.right),
    y: clampAxis(camera.y, view.y, bounds.top, bounds.bottom),
  };
}

// A resize retains zoom and centre; extend the margins only if needed
// to accommodate the new viewport. No expansion during panning or zooming.
export function marginsForCamera(
  width: number,
  height: number,
  view: Point,
  camera: Camera,
) {
  return {
    x: Math.max(
      camera.x / camera.scale,
      (view.x - camera.x) / camera.scale - width,
    ),
    y: Math.max(
      camera.y / camera.scale,
      (view.y - camera.y) / camera.scale - height,
    ),
  };
}
