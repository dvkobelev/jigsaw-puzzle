import assert from "node:assert/strict";
import {
  connect,
  initializeAnchors,
  connectionWave,
  validSnapTolerance,
} from "../src/assembly.ts";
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
function join(a, rest, visible = () => true) {
  const owner = [];
  for (const g of [a, ...rest]) for (const i of g.ids) owner[i] = g;
  return connect(a, rest, owner, neighbors, cols, rows, 10, visible);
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
assert.equal(validSnapTolerance(undefined), 30);
assert.equal(validSnapTolerance(0), 0);
assert.equal(validSnapTolerance(100), 50);
assert.equal(validSnapTolerance(-10), 0);
console.log(
  "Connection wave: nearest contact, two steps, no expansion across gaps; snap range passed",
);
