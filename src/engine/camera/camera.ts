export type Point = { x: number; y: number };
export type Camera = Point & { scale: number };
export type Viewport = { width: number; height: number; ratio: number };

// Persist a viewport-independent world centre and CSS-pixel scale.
export type CameraView = { centerX: number; centerY: number; scale: number };

export function captureCameraView(
  camera: Camera,
  viewport: Viewport,
): CameraView {
  return {
    centerX: (viewport.width / 2 - camera.x) / camera.scale,
    centerY: (viewport.height / 2 - camera.y) / camera.scale,
    scale: camera.scale / viewport.ratio,
  };
}

export function sameCameraView(a?: CameraView, b?: CameraView) {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.centerX === b.centerX &&
      a.centerY === b.centerY &&
      a.scale === b.scale)
  );
}

export function restoreCameraView(
  saved: CameraView | undefined,
  viewport: Viewport,
  bounds: { left: number; right: number; top: number; bottom: number },
): Camera | undefined {
  if (
    !saved ||
    !Number.isFinite(saved.centerX) ||
    !Number.isFinite(saved.centerY) ||
    !Number.isFinite(saved.scale) ||
    saved.scale <= 0
  )
    return undefined;
  const view = { x: viewport.width, y: viewport.height };
  const scale = Math.max(
    saved.scale * viewport.ratio,
    workspaceFitScale(view, bounds),
  );
  const x = view.x / 2 - saved.centerX * scale;
  const y = view.y / 2 - saved.centerY * scale;
  if (![scale, x, y].every(Number.isFinite)) return undefined;
  return clampCameraToWorkspace({ x, y, scale }, view, bounds);
}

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

// Keep the centre and scale after a resize unless the new viewport would
// zoom out past the whole fixed workspace; then use its overview scale.
export function constrainResizedCamera(
  camera: Camera,
  view: Point,
  bounds: { left: number; right: number; top: number; bottom: number },
): Camera {
  const scale = Math.max(camera.scale, workspaceFitScale(view, bounds));
  const centre = { x: view.x / 2, y: view.y / 2 };
  return clampCameraToWorkspace(
    transformCamera(camera, centre, centre, scale),
    view,
    bounds,
  );
}
