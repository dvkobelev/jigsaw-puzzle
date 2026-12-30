import assert from "node:assert/strict";
import { test } from "node:test";
import {
  rotationDuration,
  rotationFadeIn,
  rotationFadeOut,
  rotationLightOpacity,
} from "./rotation-light.ts";
test("initial lighting fades, bitmap is rebuilt while flat, then final light fades in", () => {
  const ready = rotationDuration - rotationFadeIn;
  assert.equal(rotationLightOpacity(0), 1);
  assert.equal(rotationLightOpacity(rotationFadeOut / 2), 0.5);
  assert.equal(rotationLightOpacity(rotationFadeOut), 0);
  assert.equal(rotationLightOpacity(ready, ready), 0);
  assert.equal(rotationLightOpacity(ready + rotationFadeIn / 2, ready), 0.5);
  assert.equal(rotationLightOpacity(rotationDuration, ready), 1);
  assert.equal(
    rotationLightOpacity(rotationDuration + 50),
    0,
    "slow rasterization stays flat",
  );
  assert.equal(
    rotationLightOpacity(rotationDuration + 50, rotationDuration + 50),
    0,
  );
});
