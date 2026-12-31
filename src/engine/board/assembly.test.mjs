import assert from "node:assert/strict";
import {
  connect,
  initializeAnchors,
  connectionWave,
  validSnapTolerance,
  validAngleTolerance,
} from "./assembly.ts";
import { rotatePoint, worldPoint, angleOf } from "./pose.ts";
const cols = 4,
  rows = 3,
  n = cols * rows;
const neighbors = Array.from({ length: n }, (_, i) => [
  i % cols ? i - 1 : -1,
  i % cols < cols - 1 ? i + 1 : -1,
  i - cols,
  i + cols,
]);
const make = (id, x, y = 0, locked = false) => ({ x, y, ids: [id], locked });
function join(a, rest, visible = () => true, rotation) {
  const owner = [];
  for (const g of [a, ...rest]) for (const i of g.ids) owner[i] = g;
  return connect(a, rest, owner, neighbors, cols, rows, 10, visible, rotation);
}
let a = make(5, 2, 2);
assert.deepEqual(join(a, []), []);
assert.equal(a.locked, false);
assert.equal(a.x, 2);
a = make(0, 2, 3);
assert.deepEqual(join(a, []), [0]);
assert.equal(a.locked, true);
assert.equal(a.x, 0);
assert.equal(a.y, 0);
a = make(1, 5, 2);
let corner = make(0, 0, 0, true);
assert.deepEqual(join(a, [corner]), [1, 0]);
assert(a.locked);
assert.equal(a.x, 0);
a = make(5, 5);
const other = make(6, 7);
assert.deepEqual(join(a, [other]), [5, 6]);
assert.equal(a.locked, false);
assert.equal(a.x, 7);
a = make(5, 5);
assert.deepEqual(join(a, [make(0, 0, 0, true)]), []);
assert(!a.locked);
a = make(1, 5);
assert.deepEqual(
  join(a, [corner], () => false),
  [],
);
assert(!a.locked);
let old = [
  { x: 0, y: 0, ids: [0, 1] },
  { x: 0, y: 0, ids: [5] },
  { x: 20, y: 10, ids: [3] },
];
initializeAnchors(old, cols, rows);
assert(old[0].locked);
assert(!old[1].locked);
assert(!old[2].locked);
console.log("Anchors and dependent connections passed");

const whole = { ids: [0, 1, 2, 3, 4, 5, 6, 8] };
const wave = connectionWave([0, 1, 1], whole, neighbors);
assert.deepEqual(
  new Map(wave.map(({ id, depth }) => [id, depth])),
  new Map([
    [0, 0],
    [1, 0],
    [4, 1],
    [2, 1],
    [5, 1],
    [8, 2],
    [3, 2],
    [6, 2],
  ]),
);
assert.deepEqual(connectionWave([0], { ids: [0, 2] }, neighbors), [
  { id: 0, depth: 0 },
]);
assert.equal(validSnapTolerance(undefined), 35);
assert.equal(validSnapTolerance(0), 0);
assert.equal(validSnapTolerance(100), 50);
assert.equal(validSnapTolerance(-10), 0);
console.log(
  "Connection wave: nearest contact, two steps, no expansion across gaps; snap range passed",
);

// The seam is far from the image origin. Matching translations is incorrect
// if angles differ; matching the seam in world coordinates is not.
const rad = (degrees) => (degrees * Math.PI) / 180;
const width = 300,
  height = 200;
const rotation = { width, height, tolerance: rad(7) };
function poseAt(ids, angle, local, world) {
  const offset = rotatePoint(local.x, local.y, angle);
  return { ids, angle, x: world.x - offset.x, y: world.y - offset.y };
}
const seam = { x: 900, y: 300 }; // IDs 6 and 7 share a vertical seam.
const target = { x: 1050, y: 410 };
for (const [left, right, degrees, shouldJoin] of [
  [5, 0, 7, true],
  [355, 0, 7, true],
  [5, 0, 0, false],
  [8, 0, 7, false],
  [90, 0, 15, false],
  [93, 90, 7, true],
  [5, 0, 5, true],
]) {
  const a = poseAt([6], rad(left), seam, target);
  const b = poseAt([7], rad(right), seam, target);
  const original = structuredClone(b);
  const changed = [];
  const result = join(a, [b], () => true, {
    ...rotation,
    tolerance: rad(degrees),
    onAngleChange: (group) => changed.push(...group.ids),
  });
  assert.equal(!!result.length, shouldJoin);
  assert.deepEqual(b, original, "stationary free group never rotates");
  if (shouldJoin) {
    assert.equal(angleOf(a), angleOf(b));
    assert.equal(a.x, b.x);
    assert.equal(a.y, b.y);
    assert.deepEqual(changed, [6]);
  } else assert.deepEqual(changed, []);
}
const distant = poseAt([6], rad(5), seam, { x: target.x + 11, y: target.y });
assert.deepEqual(
  join(distant, [poseAt([7], 0, seam, target)], () => true, rotation),
  [],
);
const falseOriginMatch = { ids: [6], angle: rad(5), x: 150, y: 110 };
assert.deepEqual(
  join(falseOriginMatch, [{ ids: [7], x: 150, y: 110 }], () => true, rotation),
  [],
);
// A corner can anchor at a near-zero angle, but an inner piece cannot.
const cornerCenter = { x: 1050, y: 500 };
const nearCorner = poseAt([11], rad(355), cornerCenter, cornerCenter);
assert.deepEqual(
  join(nearCorner, [], () => true, rotation),
  [11],
);
assert.equal(nearCorner.locked, true);
assert.equal(angleOf(nearCorner), 0);
assert.deepEqual(
  worldPoint(nearCorner, cornerCenter.x, cornerCenter.y),
  cornerCenter,
);
const inner = poseAt([6], rad(5), seam, seam);
assert.deepEqual(
  join(inner, [], () => true, rotation),
  [],
);
// Locked neighbour is preferred over a nearby free one; its angle is exact.
const anchored = { ids: [7, 11], x: 0, y: 0, locked: true };
const arriving = poseAt([6], rad(5), seam, seam);
assert.ok(join(arriving, [anchored], () => true, rotation).length);
assert.equal(arriving.locked, true);
assert.equal(angleOf(arriving), 0);
assert.equal(validAngleTolerance(undefined), 10);
assert.equal(validAngleTolerance(0), 0);
assert.equal(validAngleTolerance(100), 15);
assert.equal(validAngleTolerance(-1), 0);
console.log(
  "Angular snap: seam coordinates, exact/disabled tolerance, wraparound, anchors and stationary reference passed",
);
