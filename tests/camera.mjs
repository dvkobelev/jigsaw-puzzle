import assert from "node:assert/strict";
import { resizeCamera, transformCamera, pinch } from "../src/camera.ts";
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
