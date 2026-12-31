import assert from "node:assert/strict";
import { doubleTap, validRotationGesture } from "./double-tap.ts";
const g = { ids: [1], x: 0, y: 0 };
const h = { ids: [2], x: 0, y: 0 };
const t = doubleTap();
const tap = (group, time, surface = "pocket", x = 20) =>
  t.tap(group, { x, y: 20 }, time, "touch", surface);
assert.equal(tap(g, 0), false);
assert.equal(tap(g, 200), true);
assert.equal(tap(g, 220), false);
assert.equal(tap(h, 300), false);
assert.equal(tap(h, 400, "board"), false);
assert.equal(tap(h, 450, "board", 100), false);
t.clear();
assert.equal(tap(h, 500, "board", 100), false);
assert.equal(tap(h, 900, "board", 100), false);
assert.equal(tap(h, 1000, "board", 100), true);

assert.equal(validRotationGesture(undefined), "single");
assert.equal(validRotationGesture("double"), "double");
assert.equal(validRotationGesture("single"), "single");
assert.equal(validRotationGesture("invalid"), "single");
