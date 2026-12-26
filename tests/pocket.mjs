import assert from "node:assert/strict";
import {
  resolvePocketPosition,
  pocketLayout,
  pocketCell,
  pocketIndexAt,
  reflowPocketScroll,
  firstPocketIndex,
  clampPocketScroll,
  pocketGestureAxes,
  maxPocketWidth,
} from "../src/pocket.ts";
assert.equal(resolvePocketPosition("auto", 390, 844), "bottom");
assert.equal(resolvePocketPosition("auto", 844, 390), "bottom");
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
