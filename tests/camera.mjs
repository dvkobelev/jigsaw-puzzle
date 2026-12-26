import assert from "node:assert/strict";
import {
  resizeCamera,
  transformCamera,
  pinch,
  viewportMargins,
  imageFitScale,
  workspaceFitScale,
  clampCameraToWorkspace,
  marginsForCamera,
} from "../src/camera.ts";
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
const world = (camera, p) => ({
  x: (p.x - camera.x) / camera.scale,
  y: (p.y - camera.y) / camera.scale,
});
const point = (a, b) => {
  close(a.x, b.x);
  close(a.y, b.y);
};
const center = (v) => ({ x: v.width / 2, y: v.height / 2 });
const initial = { scale: 0.72, x: -140, y: 220 };
const old = { width: 1200, height: 800, ratio: 1 };
for (const next of [
  { width: 650, height: 1100, ratio: 1 },
  { width: 2160, height: 900, ratio: 2 },
  { width: 780, height: 1550, ratio: 2 },
]) {
  const c = resizeCamera(initial, old, next);
  close(c.scale / next.ratio, initial.scale / old.ratio);
  point(world(c, center(next)), world(initial, center(old)));
  const back = resizeCamera(c, next, old);
  point(back, initial);
  close(back.scale, initial.scale);
}
const before = pinch({ x: 100, y: 160 }, { x: 260, y: 180 });
const after = pinch({ x: 45, y: 180 }, { x: 365, y: 220 });
const c = transformCamera(
  initial,
  before.center,
  after.center,
  (initial.scale * after.distance) / before.distance,
);
point(world(c, after.center), world(initial, before.center));
console.log("Camera resize, DPR changes and pinch focal point passed");

for (const [w, h] of [
  [1000, 1000],
  [6000, 100],
  [100, 6000],
]) {
  for (const view of [
    { x: 390, y: 700 },
    { x: 1440, y: 700 },
  ]) {
    const scale = imageFitScale(w, h, view);
    const margins = viewportMargins(w, h, view);
    close(margins.x * scale, view.x);
    close(margins.y * scale, view.y);
    const bounds = {
      left: -margins.x,
      right: w + margins.x,
      top: -margins.y,
      bottom: h + margins.y,
    };
    const overviewScale = workspaceFitScale(view, bounds);
    assert.ok(overviewScale < scale);
    assert.ok((bounds.right - bounds.left) * overviewScale <= view.x + 1e-8);
    assert.ok((bounds.bottom - bounds.top) * overviewScale <= view.y + 1e-8);
    const overview = clampCameraToWorkspace(
      { scale: overviewScale, x: -1e9, y: 1e9 },
      view,
      bounds,
    );
    close(overview.x + (w * overviewScale) / 2, view.x / 2);
    close(overview.y + (h * overviewScale) / 2, view.y / 2);
    const c = {
      scale,
      x: (view.x - w * scale) / 2,
      y: (view.y - h * scale) / 2,
    };
    assert.deepEqual(clampCameraToWorkspace(c, view, bounds), c);
    const min = clampCameraToWorkspace(
      { scale, x: -1e9, y: -1e9 },
      view,
      bounds,
    );
    close((view.x - min.x) / scale, bounds.right);
    close((view.y - min.y) / scale, bounds.bottom);
    const max = clampCameraToWorkspace({ scale, x: 1e9, y: 1e9 }, view, bounds);
    close(-max.x / scale, bounds.left);
    close(-max.y / scale, bounds.top);
    const newView = { x: view.x * 10, y: view.y * 10 };
    const resized = resizeCamera(
      c,
      { width: view.x, height: view.y, ratio: 1 },
      { width: newView.x, height: newView.y, ratio: 1 },
    );
    const expanded = marginsForCamera(w, h, newView, resized);
    const nextBounds = {
      left: -Math.max(margins.x, expanded.x),
      right: w + Math.max(margins.x, expanded.x),
      top: -Math.max(margins.y, expanded.y),
      bottom: h + Math.max(margins.y, expanded.y),
    };
    point(clampCameraToWorkspace(resized, newView, nextBounds), resized);
  }
}
console.log(
  "Image fit, dynamic viewport margins, strict pan limits and resize expansion passed",
);
