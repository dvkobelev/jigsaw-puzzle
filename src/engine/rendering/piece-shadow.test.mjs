import assert from "node:assert/strict";
import {
  overlappingGroups,
  shadowFadeDuration,
  shadowOpacity,
} from "./piece-shadow.ts";

const tiles = Array.from({ length: 16 }, (_, id) => ({
  x: (id % 4) * 100,
  y: Math.floor(id / 4) * 100,
}));
const anchored = { ids: [0, 1, 4, 5], x: 0, y: 0, locked: true };
const stacked = { ids: [10], x: -100, y: -100 };
const nearby = { ids: [2], x: 0, y: 0 };
const separate = { ids: [15], x: 500, y: -500 };
const otherStack = { ids: [12], x: 100, y: -200 };
assert.deepEqual(
  overlappingGroups(
    [anchored, stacked, nearby, separate, otherStack],
    tiles,
    100,
    100,
  ),
  new Set([stacked, otherStack]),
);
assert.deepEqual(
  overlappingGroups([anchored, nearby], tiles, 100, 100),
  new Set(),
);
const joined = { ids: [10, 11], x: -100, y: -100 };
assert.deepEqual(overlappingGroups([joined], tiles, 100, 100), new Set());
assert.deepEqual(
  overlappingGroups([anchored, joined], tiles, 100, 100),
  new Set([joined]),
);
assert.deepEqual(
  overlappingGroups([separate, { ids: [14], x: 600, y: -500 }], tiles, 100, 100)
    .size,
  1,
);
assert.equal(shadowOpacity(10, 10), 1);
assert.ok(shadowOpacity(10 + shadowFadeDuration / 2, 10) > 0);
assert.ok(shadowOpacity(10 + shadowFadeDuration / 2, 10) < 1);
assert.equal(shadowOpacity(10 + shadowFadeDuration, 10), 0);
console.log(
  "Stacking order, anchored and joined groups, negative coordinates and shadow fade passed",
);
