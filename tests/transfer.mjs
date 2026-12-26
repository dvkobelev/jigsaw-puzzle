import assert from "node:assert/strict";
import { transferScale, transferDistance } from "../src/transfer.ts";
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
