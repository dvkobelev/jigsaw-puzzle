import assert from "node:assert/strict";
import {
  resizeCamera,
  captureCameraView,
  restoreCameraView,
  sameCameraView,
  transformCamera,
  pinch,
  imageFitScale,
  workspaceFitScale,
  clampCameraToWorkspace,
  constrainResizedCamera,
} from "./camera.ts";
import { imageMargins } from "../board/workspace.ts";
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
    const margins = imageMargins(w, h);
    close(margins.x, Math.sqrt(w * h));
    close(margins.y, margins.x);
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
    point(clampCameraToWorkspace(c, view, bounds), c);
    const min = clampCameraToWorkspace(
      { scale, x: -1e9, y: -1e9 },
      view,
      bounds,
    );
    const max = clampCameraToWorkspace({ scale, x: 1e9, y: 1e9 }, view, bounds);
    if ((bounds.right - bounds.left) * scale >= view.x) {
      close((view.x - min.x) / scale, bounds.right);
      close(-max.x / scale, bounds.left);
    } else {
      close(min.x + (w * scale) / 2, view.x / 2);
      close(min.x, max.x);
    }
    if ((bounds.bottom - bounds.top) * scale >= view.y) {
      close((view.y - min.y) / scale, bounds.bottom);
      close(-max.y / scale, bounds.top);
    } else {
      close(min.y + (h * scale) / 2, view.y / 2);
      close(min.y, max.y);
    }
    const newView = { x: view.x * 10, y: view.y * 10 };
    const resized = resizeCamera(
      c,
      { width: view.x, height: view.y, ratio: 1 },
      { width: newView.x, height: newView.y, ratio: 1 },
    );
    const constrained = constrainResizedCamera(resized, newView, bounds);
    close(constrained.scale, workspaceFitScale(newView, bounds));
    close(constrained.x + (w * constrained.scale) / 2, newView.x / 2);
    close(constrained.y + (h * constrained.scale) / 2, newView.y / 2);
    // The logical bounds do not grow to accommodate a larger screen.
    assert.deepEqual(imageMargins(w, h), margins);
  }
}
console.log(
  "Image fit, fixed geometric margins, strict pan limits and constrained resize passed",
);

// Saved view uses world coordinates and CSS scale, not viewport offsets.
const bounds = { left: -1000, right: 2000, top: -1000, bottom: 2000 };
const snapshot = captureCameraView(initial, old);
for (const next of [
  old,
  { width: 650, height: 1100, ratio: 1 },
  { width: 2160, height: 900, ratio: 2 },
]) {
  const reopened = restoreCameraView(snapshot, next, bounds);
  const expected = resizeCamera(initial, old, next);
  point(reopened, expected);
  close(reopened.scale, expected.scale);
  const captured = captureCameraView(reopened, next);
  close(captured.centerX, snapshot.centerX);
  close(captured.centerY, snapshot.centerY);
  close(captured.scale, snapshot.scale);
}
assert.ok(sameCameraView(snapshot, { ...snapshot }));
assert.ok(
  !sameCameraView(snapshot, { ...snapshot, scale: snapshot.scale + 1 }),
);
assert.ok(!sameCameraView(snapshot, undefined));
for (const invalid of [
  undefined,
  {},
  { ...snapshot, scale: 0 },
  { ...snapshot, scale: -1 },
  { ...snapshot, centerX: Infinity },
])
  assert.equal(restoreCameraView(invalid, old, bounds), undefined);
const constrained = restoreCameraView(
  { centerX: 1e9, centerY: -1e9, scale: 0.0001 },
  old,
  bounds,
);
close(
  constrained.scale,
  workspaceFitScale({ x: old.width, y: old.height }, bounds),
);
assert.deepEqual(
  constrained,
  clampCameraToWorkspace(constrained, { x: old.width, y: old.height }, bounds),
);
console.log(
  "Camera snapshots restore across DPR/viewport changes and respect workspace limits",
);
