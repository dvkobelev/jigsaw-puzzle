import assert from "node:assert/strict";
import {
  resolvePocketPosition,
  pocketLayout,
  pocketCell,
  pocketIndexAt,
  pocketInsertionIndex,
  isPocketDrop,
  reflowPocketScroll,
  firstPocketIndex,
  pocketScrollForIndex,
  clampPocketScroll,
  pocketGestureAxes,
  maxPocketWidth,
  reflowPocketMotion,
  pocketMotionAt,
  pocketReleaseVelocity,
  pocketFlingStep,
} from "./pocket.ts";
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
// Persist the identity/index of the first visible tile, not CSS pixels.
assert.equal(pocketScrollForIndex(bottom, 100, 25), 25 * bottom.pitch);
assert.equal(firstPocketIndex(right, pocketScrollForIndex(right, 100, 25)), 24);
assert.equal(firstPocketIndex(wider, pocketScrollForIndex(wider, 100, 25)), 24);
assert.equal(pocketScrollForIndex(bottom, 100, 0), 0);
assert.equal(pocketScrollForIndex(bottom, 100, -1), 0);
assert.equal(pocketScrollForIndex(bottom, 100, 100), 0);
assert.equal(
  pocketScrollForIndex(right, 100, 99),
  clampPocketScroll(right, 100, Infinity),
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
const {
  pocketMetrics,
  validPocketSize,
  effectivePocketScale,
  validPocketZoom,
} = await import("./pocket.ts");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
near(effectivePocketScale(100, 300), 1.1);
near(effectivePocketScale(100, 1000), 1.1);
near(effectivePocketScale(100, 24), 1.65);
near(effectivePocketScale(100, 12), 1.65);
near(effectivePocketScale(120, 24), 1.98);
assert.ok(
  effectivePocketScale(100, 100) > 1.1 && effectivePocketScale(100, 100) < 1.65,
);
const regular = pocketMetrics(true, Infinity, 100, 170, 170, 148, 148);
const larger = pocketMetrics(true, Infinity, 125, 170, 170, 148, 148);
near(larger.thumbnailScale, regular.thumbnailScale * 1.25);
const child = pocketMetrics(true, Infinity, 100, 170, 170, 148, 148, 24);
near(child.thumbnailScale, regular.thumbnailScale * 1.5);
assert.ok(Math.abs(larger.pitchX - regular.pitchX * 1.25) <= 1);
assert.equal(validPocketSize(undefined), 100);
assert.equal(validPocketSize(1000), 150);
assert.equal(validPocketSize(60), 60);
assert.equal(
  pocketLayout("right", larger.pitchX * 3, 500, larger.pitchX, larger.pitchY)
    .columns,
  3,
);

assert.equal(validPocketZoom(undefined), 1);
assert.equal(validPocketZoom(0), 0.6);
assert.equal(validPocketZoom(9), 2.5);
assert.equal(validPocketZoom(1.13), 1.15);
near(effectivePocketScale(100, 300, 2), 2.2);
near(effectivePocketScale(120, 24, 1.5), 2.97);
const zoomed = pocketMetrics(
  true,
  Infinity,
  100,
  170,
  170,
  148,
  148,
  300,
  2,
  300,
);
near(zoomed.thumbnailScale, regular.thumbnailScale * 2);
const narrow = pocketMetrics(
  true,
  Infinity,
  100,
  170,
  170,
  148,
  148,
  300,
  2.5,
  120,
);
assert.ok(narrow.pitchX <= 120);
assert.ok(narrow.thumbnailScale > regular.thumbnailScale);
const short = pocketMetrics(false, 140, 150, 170, 170, 148, 148, 24, 2.5);
assert.ok(short.thumbnailScale * 148 <= 140);

// The rotating card uses the same slot pitch when zoomed and when the
// narrow side pocket is constrained to one column.
for (const zoom of [0.6, 1, 2.5]) {
  const bottomNormal = pocketMetrics(
    false,
    120,
    100,
    170,
    170,
    148,
    148,
    300,
    zoom,
  );
  const bottomRotated = pocketMetrics(
    false,
    120,
    100,
    170,
    170,
    148,
    148,
    300,
    zoom,
    Infinity,
    160,
  );
  assert.equal(bottomRotated.pitchX, bottomNormal.pitchX);
  assert.ok(
    bottomRotated.thumbnailScale * 160 <= Math.min(bottomRotated.pitchX, 120),
  );
  const sideRotated = pocketMetrics(
    true,
    Infinity,
    100,
    170,
    170,
    148,
    148,
    300,
    zoom,
    90,
    160,
  );
  assert.ok(sideRotated.pitchX <= 90);
  assert.ok(sideRotated.thumbnailScale * 160 <= sideRotated.pitchX);
}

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

// Inertia uses the most recent movement and stops after a pause.
const swipe = [
  { scroll: 0, time: 0 },
  { scroll: 40, time: 40 },
  { scroll: 80, time: 80 },
];
assert.equal(pocketReleaseVelocity(swipe, 80), 1);
assert.equal(pocketReleaseVelocity(swipe, 180), 0);
assert.equal(
  pocketReleaseVelocity(
    [
      { scroll: 0, time: 0 },
      { scroll: 5, time: 80 },
    ],
    80,
  ),
  0,
);
assert.equal(
  pocketReleaseVelocity(
    [
      { scroll: 0, time: 0 },
      { scroll: 1000, time: 20 },
    ],
    20,
  ),
  10,
);
assert.equal(
  pocketReleaseVelocity(
    [
      { scroll: 0, time: 0 },
      { scroll: 80, time: 40 },
    ],
    40,
  ),
  3,
);
const strong = pocketReleaseVelocity(
  [
    { scroll: 0, time: 0 },
    { scroll: 140, time: 40 },
  ],
  40,
);
assert.ok(strong > 7 && strong < 10, "fast swipes have extra momentum");
assert.ok(
  pocketFlingStep(strong, 2000).delta > 2500,
  "a fast swipe crosses dozens of slots",
);
assert.ok(
  pocketFlingStep(0.5, 2000).delta < 180,
  "slow swipes remain controlled",
);
assert.ok(pocketReleaseVelocity([...swipe, { scroll: 60, time: 95 }], 95) < 0);
const firstStep = pocketFlingStep(2, 20);
const secondStep = pocketFlingStep(firstStep.velocity, 40);
const combinedStep = pocketFlingStep(2, 60);
assert.ok(
  Math.abs(firstStep.delta + secondStep.delta - combinedStep.delta) < 1e-8,
);
assert.ok(Math.abs(secondStep.velocity - combinedStep.velocity) < 1e-8);
assert.equal(pocketFlingStep(1, 2000).velocity, 0);
assert.ok(pocketFlingStep(-1, 16).delta < 0);
console.log(
  "Touch fling velocity, reversal, pause, damping and frame-rate independence passed",
);

const bottomDrop = { left: 0, top: 700, width: 390, height: 100 };
assert.equal(isPocketDrop(false, bottomDrop, 200, 699), false);
assert.equal(isPocketDrop(false, bottomDrop, 200, 730), true);
assert.equal(isPocketDrop(false, bottomDrop, 200, 800), true);
assert.equal(isPocketDrop(false, bottomDrop, 200, 920), true);
assert.equal(isPocketDrop(false, bottomDrop, 440, 920), true);
assert.equal(isPocketDrop(false, bottomDrop, -10, 750), false);
const rightDrop = { left: 800, top: 60, width: 200, height: 540 };
assert.equal(isPocketDrop(true, rightDrop, 799, 300), false);
assert.equal(isPocketDrop(true, rightDrop, 900, 300), true);
assert.equal(isPocketDrop(true, rightDrop, 1000, 300), true);
assert.equal(isPocketDrop(true, rightDrop, 1220, 300), true);
assert.equal(isPocketDrop(true, rightDrop, 1220, 700), true);
assert.equal(isPocketDrop(true, rightDrop, 900, 10), false);
assert.equal(isPocketDrop(true, undefined, 1220, 300), false);
console.log(
  "Pocket drop zones accept outward overshoot without stealing field-side drops",
);
