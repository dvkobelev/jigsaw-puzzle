import assert from "node:assert/strict";
import {
  deviceRatio,
  renderRatio,
  validRenderQuality,
  watchDeviceRatio,
} from "./display.ts";

assert.equal(validRenderQuality(undefined), 0);
assert.equal(validRenderQuality(999), 0);
assert.equal(validRenderQuality(75), 75);
assert.equal(renderRatio(0, 3), 2);
assert.equal(renderRatio(0, 1.25), 1.25);
assert.equal(renderRatio(100, 2), 1);
assert.equal(renderRatio(150, 1.25), 1.25);
assert.equal(renderRatio(50, 2), 0.5);
assert.equal(deviceRatio(), 1);
const watchers = new Map();
globalThis.devicePixelRatio = 2;
globalThis.matchMedia = (query) => ({
  addEventListener(_type, callback) {
    watchers.set(query, callback);
  },
  removeEventListener() {
    watchers.delete(query);
  },
});
const values = [];
const unsubscribe = watchDeviceRatio(() => values.push(deviceRatio()));
const change = watchers.get("(resolution: 2dppx)");
globalThis.devicePixelRatio = 1.25;
change();
assert.deepEqual(values, [2, 1.25]);
assert.deepEqual([...watchers.keys()], ["(resolution: 1.25dppx)"]);
unsubscribe();
assert.equal(watchers.size, 0);
console.log("Display resolution caps, DPR changes and observer cleanup passed");
