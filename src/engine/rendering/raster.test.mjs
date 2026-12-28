import assert from "node:assert/strict";
import {
  rasterDimensions,
  validRasterQuality,
  defaultRasterQuality,
  validRasterTarget,
  defaultRasterTarget,
  validRasterBudget,
  autoRasterBudget,
  budgetMiB,
} from "./raster.ts";

assert.equal(validRasterQuality(undefined), defaultRasterQuality);
assert.equal(validRasterQuality(999), 300);
assert.equal(validRasterQuality(0), 100);
const small = rasterDimensions(74, 74, 40, 1000, defaultRasterQuality, false);
assert.equal(small.scale, 2.5);
assert.equal(small.width, 185);
const mobile = rasterDimensions(74, 74, 40, 1000, 300, true);
assert.ok(mobile.scale > 2 && mobile.scale < 3);
assert.ok(mobile.pixels <= 24_000_000);
const native = rasterDimensions(74, 74, 40, 1000, 100, true);
assert.equal(native.width, 74);
const larger = rasterDimensions(190, 190, 108, 100, 300, false);
assert.ok(larger.scale > 1 && larger.scale < 1.2);
assert.equal(rasterDimensions(400, 400, 220, 100, 300, false).scale, 1);
const extreme = rasterDimensions(4500, 12, 4, 100, 300, true);
assert.ok(extreme.width <= 4096);
assert.ok(
  rasterDimensions(315, 315, 180, 1000, 300, true).pixels <= 24_000_000,
);
assert.equal(rasterDimensions(315, 315, 180, 1000, 300, false).scale, 1);
console.log("Adaptive raster quality, mobile and desktop limits passed");

assert.equal(validRasterBudget(undefined), 0);
assert.equal(validRasterBudget(999), 0);
assert.equal(validRasterBudget(48), 48);
assert.equal(autoRasterBudget(true), 24);
assert.equal(autoRasterBudget(false), 64);
assert.equal(budgetMiB(128), 488);
const higherBudget = rasterDimensions(74, 74, 40, 1000, 300, true, 48);
assert.ok(
  higherBudget.scale > mobile.scale && higherBudget.pixels <= 48_000_000,
);
const lowerDesktop = rasterDimensions(315, 315, 180, 1000, 100, false, 24);
assert.ok(lowerDesktop.scale < 1 && lowerDesktop.pixels <= 24_000_000);
assert.deepEqual(rasterDimensions(74, 74, 40, 1000, 300, true, 0), mobile);
console.log("Manual budget, auto defaults and desktop cap passed");

assert.equal(validRasterTarget(undefined), defaultRasterTarget);
assert.equal(validRasterTarget(999), defaultRasterTarget);
assert.equal(validRasterTarget(256), 256);
assert.equal(
  rasterDimensions(400, 400, 220, 100, 300, false, 0, 384).scale,
  384 / 220,
);
assert.equal(rasterDimensions(190, 190, 108, 100, 300, false, 0, 512).scale, 3);
assert.equal(rasterDimensions(190, 190, 108, 100, 100, false, 0, 512).scale, 1);
assert.equal(rasterDimensions(190, 190, 108, 100, 300, false, 0, 64).scale, 1);
assert.ok(
  rasterDimensions(315, 315, 180, 1000, 300, false, 48, 512).pixels <=
    48_000_000,
);
assert.deepEqual(rasterDimensions(74, 74, 40, 1000, 300, true, 0, 512), mobile);
console.log("Configurable raster target respects quality and memory caps");

const { overviewRaster } = await import("./overview.ts");
for (const mobile of [true, false]) {
  for (const [w, h] of [
    [4500, 6200],
    [3000, 3000],
    [600000, 30],
    [30, 600000],
  ]) {
    const overview = overviewRaster(w, h, 2.5, mobile);
    assert.ok(
      overview.width * overview.height <= (mobile ? 2_500_000 : 4_000_000),
    );
    assert.ok(
      Math.max(overview.width, overview.height) <= (mobile ? 3072 : 4096),
    );
    assert.ok(overview.maxScale <= 2.5);
    assert.equal(overview.maxScale, Math.min(overview.scaleX, overview.scaleY));
  }
}
console.log("Overview composition obeys a separate bounded pixel budget");
