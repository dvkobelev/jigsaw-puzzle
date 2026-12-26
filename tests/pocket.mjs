import assert from "node:assert/strict";
import {
  resolvePocketPosition,
  pocketLayout,
  pocketCell,
  pocketIndexAt,
  pocketInsertionIndex,
  reflowPocketScroll,
  firstPocketIndex,
  clampPocketScroll,
  pocketGestureAxes,
  maxPocketWidth,
  reflowPocketMotion,
  pocketMotionAt,
} from "../src/pocket.ts";
assert.equal(resolvePocketPosition("auto", 390, 844), "bottom");
assert.equal(resolvePocketPosition("auto", 844, 390), "right");
assert.equal(resolvePocketPosition("auto", 667, 375), "right");
assert.equal(resolvePocketPosition("auto", 1000, 800), "bottom");
assert.equal(resolvePocketPosition("auto", 1600, 900), "right");
assert.equal(resolvePocketPosition("bottom", 1920, 1080), "bottom");
assert.equal(resolvePocketPosition("right", 390, 844), "right");
assert.equal(maxPocketWidth(390), 175);
const bottom = pocketLayout("bottom", 400, 98);
const right = pocketLayout("right", 200, 600);
const wider = pocketLayout("right", 400, 600);
assert.equal(right.columns, 2);
assert.equal(wider.columns, 4);
assert.deepEqual(pocketCell(right, 3, 10), { x: 100, y: 82 });
assert.equal(pocketIndexAt(right, 150, 100, 10), 3);
assert.equal(pocketIndexAt(bottom, 50, 20, 92), 1);
assert.deepEqual(pocketGestureAxes(true, -20, 2), { along: 2, outward: -20 });
assert.deepEqual(pocketGestureAxes(false, 2, -20), { along: 2, outward: -20 });
assert.equal(clampPocketScroll(right, 20, Infinity), 320);
const scroll = reflowPocketScroll(bottom, right, 25 * 92, 100);
assert.equal(firstPocketIndex(right, scroll), 24);
assert.equal(
  firstPocketIndex(wider, reflowPocketScroll(right, wider, scroll, 100)),
  24,
);
const compact = pocketLayout("right", 230, 600, 72, 68);
assert.equal(compact.columns, 3);
assert.equal(compact.gridLeft, 7);
assert.equal(compact.pitch, 68);
assert.equal(pocketIndexAt(compact, 0, 20, 0), -1);
assert.deepEqual(pocketCell(compact, 4, 10), { x: 79, y: 58 });
console.log(
  "Pocket auto layout, columns, hit coordinates, scroll bounds and reflow passed",
);
const { pocketMetrics, validPocketSize } = await import("../src/pocket.ts");
const regular = pocketMetrics(true, Infinity, 100, 170, 170, 148, 148);
const larger = pocketMetrics(true, Infinity, 125, 170, 170, 148, 148);
assert.equal(larger.thumbnailScale, regular.thumbnailScale * 1.25);
assert.ok(Math.abs(larger.pitchX - regular.pitchX * 1.25) <= 1);
assert.equal(validPocketSize(undefined), 100);
assert.equal(validPocketSize(1000), 150);
assert.equal(validPocketSize(60), 60);
assert.equal(
  pocketLayout("right", larger.pitchX * 3, 500, larger.pitchX, larger.pitchY)
    .columns,
  3,
);

// Removing the first piece slides its neighbours from the old visual cells.
const removal = reflowPocketMotion(
  ["a", "b", "c"],
  ["b", "c"],
  bottom,
  0,
  0,
  new Map(),
  0,
);
assert.deepEqual(removal.get("b"), { x: 92, y: 0, alpha: 1 });
assert.deepEqual(pocketMotionAt(removal.get("b"), 0.5), {
  x: 46,
  y: 0,
  alpha: 1,
});
assert.deepEqual(pocketMotionAt(removal.get("b"), 0), { x: 0, y: 0, alpha: 1 });
const interrupted = reflowPocketMotion(
  ["b", "c"],
  ["c"],
  bottom,
  0,
  0,
  removal,
  0.5,
);
assert.deepEqual(interrupted.get("c"), { x: 138, y: 0, alpha: 1 });
const inserted = reflowPocketMotion(
  ["b", "c"],
  ["a", "b", "c"],
  bottom,
  0,
  0,
  new Map(),
  0,
);
assert.deepEqual(inserted.get("a"), { x: 0, y: 0, alpha: 0 });
assert.deepEqual(inserted.get("b"), { x: -92, y: 0, alpha: 1 });
const sideRemoval = reflowPocketMotion(
  ["a", "b", "c", "d"],
  ["b", "c", "d"],
  right,
  0,
  0,
  new Map(),
  0,
);
assert.deepEqual(sideRemoval.get("b"), { x: 92, y: 0, alpha: 1 });
assert.deepEqual(sideRemoval.get("c"), { x: -92, y: 92, alpha: 1 });
const nearEnd = reflowPocketMotion(
  ["a", "b", "c", "d", "e"],
  ["a", "b", "c", "d"],
  bottom,
  60,
  0,
  new Map(),
  0,
);
assert.equal(nearEnd.get("a").x, -60);
console.log(
  "Animated pocket removal, insertion, interruptions, row wrapping and scroll clamping passed",
);

assert.equal(pocketInsertionIndex(bottom, 210, 45, 0, 100), 2);
assert.equal(pocketInsertionIndex(bottom, 210, 45, 184, 100), 4);
assert.equal(pocketInsertionIndex(bottom, 399, 45, 0, 2), 2);
assert.equal(pocketInsertionIndex(bottom, 200, 45, 0, 0), 0);
assert.equal(pocketInsertionIndex(compact, 110, 150, 68, 100), 10);
assert.equal(pocketInsertionIndex(compact, 0, 150, 68, 100), 9);
assert.equal(pocketInsertionIndex(compact, 230, 150, 68, 100), 11);
assert.equal(pocketInsertionIndex(compact, 230, 700, 68, 7), 7);
console.log(
  "Drop insertion follows cursor, scroll offset, columns, margins and list end",
);
