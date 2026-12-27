import assert from "node:assert/strict";
import { shuffled, shuffleInPlace } from "./shuffle.ts";

const initial = [1, 2, 3];
assert.deepEqual(
  shuffled(initial, () => 0),
  [2, 3, 1],
);
assert.deepEqual(initial, [1, 2, 3]);
shuffleInPlace(initial, () => 0);
assert.deepEqual(initial, [2, 3, 1]);
assert.deepEqual(shuffled([]), []);
console.log("In-place and non-mutating shuffle preserve the same ordering");
