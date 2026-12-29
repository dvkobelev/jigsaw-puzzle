import assert from "node:assert/strict";
import {
  alignToPhysicalPixel,
  transferScale,
  transferDistance,
  touchPocketLift,
  inspectionTarget,
  inspectionPose,
  inspectionDragPose,
  inspectionHoldDuration,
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
assert.equal(transferScale(0, touchPocketLift, -10), 0);
assert.equal(transferScale(0, touchPocketLift, 0), 0);
assert.equal(transferScale(0, touchPocketLift, 32), 24);
assert.equal(transferScale(0, touchPocketLift, 64), 48);
console.log(
  "Transfer scale remains constant inside the pocket and smoothly changes in both directions",
);

assert.equal(pocketReleaseDistance(80, 60), 39);
assert.equal(pocketReleaseDistance(160, 120), 78);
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

const inspected = { x: 30, y: 40, scale: 3 };
const origin = { x: 50, y: 80 };
const pointer = { x: 60, y: 60 };
const board = { x: 10, y: 20, scale: 2 };
assert.deepEqual(inspectionDragPose(inspected, origin, pointer, board, 0), {
  x: 40,
  y: 20,
  scale: 3,
});
assert.deepEqual(
  inspectionDragPose(inspected, origin, pointer, board, 1),
  board,
);
assert.equal(
  inspectionDragPose(inspected, origin, pointer, board, 0.5).scale,
  2.5,
);
for (const target of [0.4, 2, 4]) {
  const values = Array.from(
    { length: 11 },
    (_, i) =>
      inspectionDragPose(
        inspected,
        origin,
        pointer,
        { ...board, scale: target },
        i / 10,
      ).scale,
  );
  assert.ok(
    values.every(
      (s, i) =>
        i === 0 || (target < 3 ? s <= values[i - 1] : s >= values[i - 1]),
    ),
  );
}
console.log(
  "Inspected piece returns to the current transfer scale, while tracking pointer movement",
);

assert.equal(inspectionHoldDuration, 700);
assert.equal(
  inspectionDragPose(inspected, origin, pointer, board, -1).scale,
  inspected.scale,
);
const clampedDrag = inspectionDragPose(
  inspected,
  origin,
  { x: 999, y: 999 },
  board,
  -1,
  {
    width: 100,
    height: 80,
    rect: { left: 0, top: 0, width: 400, height: 300 },
  },
);
assert.deepEqual(clampedDrag, { x: 92, y: 52, scale: 3 });
assert.deepEqual(
  inspectionDragPose(inspected, origin, pointer, board, 2),
  board,
);
console.log("Inspection handoff fits near screen edges");
