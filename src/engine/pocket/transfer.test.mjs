import assert from "node:assert/strict";
import {
  alignToPhysicalPixel,
  transferScale,
  transferDistance,
  inspectionTarget,
  inspectionPose,
  pocketReleaseDistance,
} from "./transfer.ts";
assert.equal(alignToPhysicalPixel(10.3, 1), 10);
assert.equal(alignToPhysicalPixel(10.3, 2), 10.5);
assert.equal(alignToPhysicalPixel(-10.3, 2), -10.5);
assert.equal(alignToPhysicalPixel(10.3, 1.25), 10.4);
assert.equal(transferScale(0.5, 2, -40), 0.5);
assert.equal(transferScale(0.5, 2, 0), 0.5);
assert.equal(transferScale(0.5, 2, transferDistance / 2), 1.25);
assert.equal(transferScale(0.5, 2, transferDistance), 2);
assert.equal(transferScale(0.5, 2, 200), 2);
assert.equal(transferScale(2, 0.5, transferDistance / 2), 1.25);
assert.equal(transferScale(0.5, 2, 12, 12), 2);
console.log(
  "Transfer scale remains constant inside the pocket and smoothly changes in both directions",
);

assert.equal(pocketReleaseDistance(80, 60), 27);
assert.equal(pocketReleaseDistance(160, 120), 54);
assert.equal(pocketReleaseDistance(10, 10), 8);
const rect = { left: 20, top: 50, width: 400, height: 300 };
for (const x of [20, 200, 400]) {
  for (const y of [50, 180, 320]) {
    const from = { x, y, scale: 0.5 };
    const to = inspectionTarget(from, 100, 80, rect);
    assert.equal(to.scale, 1.5);
    assert.ok(to.x >= rect.left && to.y >= rect.top);
    assert.ok(to.x + 100 * to.scale <= rect.left + rect.width);
    assert.ok(to.y + 80 * to.scale <= rect.top + rect.height);
    assert.deepEqual(inspectionPose(from, to, 0), from);
    assert.deepEqual(inspectionPose(from, to, 1), to);
    assert.deepEqual(inspectionPose(to, from, 1), from);
  }
}
assert.ok(
  inspectionTarget({ x: 0, y: 0, scale: 2 }, 100, 100, {
    left: 0,
    top: 0,
    width: 70,
    height: 50,
  }).scale < 0.5,
);
console.log(
  "Inspection stays inside the viewport and scales smoothly; slot release follows piece size",
);
