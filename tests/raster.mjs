import assert from "node:assert/strict";
import {
  rasterDimensions,
  validRasterQuality,
  defaultRasterQuality,
} from "../src/raster.ts";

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
