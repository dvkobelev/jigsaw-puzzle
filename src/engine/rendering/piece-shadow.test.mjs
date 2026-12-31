import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const bundled = await build({
  entryPoints: [fileURLToPath(new URL("piece-shadow.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const {
  overlappingPieces,
  effectRaster,
  effectLayerBudget,
  validOverlapEffect,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundled.outputFiles[0].text).toString("base64")
);

const tiles = Array.from({ length: 16 }, (_, id) => ({
  x: (id % 4) * 100,
  y: Math.floor(id / 4) * 100,
  bounds: { left: 0, top: 0, right: 100, bottom: 100 },
}));
const anchored = { ids: [0, 1, 4, 5], x: 0, y: 0, locked: true };
const stacked = { ids: [10, 11], x: -100, y: -100 };
const adjacent = { ids: [2], x: 0, y: 0 };
const negative = { ids: [15], x: -400, y: -400 };
const otherStack = { ids: [14], x: -300, y: -400 };
const shadowed = (groups, ...dropped) => [
  ...overlappingPieces(
    groups,
    tiles,
    100,
    100,
    new WeakSet(dropped),
    (piece, below) =>
      [...below].some(({ x, y }) => x === piece.x && y === piece.y),
  ),
];

assert.deepEqual(shadowed([anchored, stacked]), []);
assert.deepEqual(shadowed([anchored, stacked], stacked), [10]);
assert.deepEqual(shadowed([stacked, anchored], stacked), []);
assert.deepEqual(shadowed([stacked], stacked), []);
assert.deepEqual(shadowed([anchored, adjacent], adjacent), []);
assert.deepEqual(shadowed([negative, otherStack], otherStack), [14]);

// Both layers fit the global budget even at the maximum zoom.
const budget = 4_000_000;
const perLayer = effectLayerBudget(budget, 2);
assert.equal(perLayer, 2_000_000);
const large = effectRaster(220, 220, 16, perLayer);
assert.ok(large.width * large.height * 2 <= budget);
assert.deepEqual(effectRaster(220, 220, 32, perLayer), large);
assert.equal(effectLayerBudget(budget, 3), effectLayerBudget(budget, 4));
assert.equal(effectLayerBudget(budget, 5), 500_000);
for (const [w, h] of [
  [1, 100000],
  [100000, 1],
  [220, 220],
  [720, 1],
]) {
  for (const limit of [100, 10000, perLayer]) {
    const sample = effectRaster(w, h, 16, limit);
    assert.ok(sample.width * sample.height <= limit);
    assert.ok(Math.max(sample.width, sample.height) <= 2048);
  }
}
const normal = effectRaster(180, 180, 1.5, perLayer);
assert.ok(normal.scale >= 1.5);

assert.equal(validOverlapEffect(undefined), "shadow");
assert.equal(validOverlapEffect(null), "shadow");
assert.equal(validOverlapEffect("off"), "off");
assert.equal(validOverlapEffect("both"), "shadow");
assert.equal(validOverlapEffect("relief"), "shadow");
