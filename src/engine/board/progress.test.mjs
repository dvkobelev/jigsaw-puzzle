import assert from "node:assert/strict";
import {
  assemblyProgress,
  progressTarget,
  progressPercent,
  legacyProgress,
  isPartyFinished,
  progressVersion,
} from "./progress.ts";

function groups(sizes) {
  let index = 0;
  return sizes.map((size) => ({
    x: 0,
    y: 0,
    ids: Array.from({ length: size }, () => index++),
    inPocket: size === 1,
  }));
}
const total = 300;
assert.equal(progressTarget(total), 299);
assert.equal(assemblyProgress(groups(Array(total).fill(1)), total), 0);
const first = assemblyProgress(
  groups([100, 100, ...Array(100).fill(1)]),
  total,
);
assert.equal(first, 198);
assert.ok(Math.abs(progressPercent(first, total) - 66.22073578595318) < 1e-8);
assert.equal(
  assemblyProgress(groups([200, ...Array(100).fill(1)]), total),
  first + 1,
);
assert.equal(assemblyProgress(groups(Array(150).fill(2)), total), 150);
assert.equal(assemblyProgress(groups([100, 100, 100]), total), 297);
assert.ok(progressPercent(297, total) < 100);
assert.equal(assemblyProgress(groups([299, 1]), total), 298);
assert.equal(assemblyProgress(groups([300]), total), progressTarget(total));
assert.equal(progressPercent(299, total), 100);
// One-piece pictures are supported, as are two-piece pictures.
assert.equal(assemblyProgress(groups([1]), 1), 1);
assert.equal(progressPercent(1, 1), 100);
assert.equal(assemblyProgress(groups([1, 1]), 2), 0);
assert.equal(assemblyProgress(groups([2]), 2), 1);
// Legacy fallback remains conservative and never mistakes an incomplete
// party for a finished one.
assert.equal(legacyProgress(1, total), 0);
assert.equal(legacyProgress(299, total), 298);
assert.equal(legacyProgress(300, total), 299);
assert.equal(legacyProgress(1, 1), 1);
console.log(
  "Progress counts joins in every group, never completes early, and handles legacy and one-piece parties",
);

const party = { cols: 2, rows: 2, progressVersion };
assert.equal(isPartyFinished({ ...party, progress: 3 }), true);
assert.equal(isPartyFinished({ ...party, progress: 2 }), false);
assert.equal(
  isPartyFinished({ ...party, progressVersion: undefined, progress: 3 }),
  false,
);
assert.equal(
  isPartyFinished({ ...party, progressVersion: undefined, progress: 4 }),
  true,
);
