import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createStore } from "jotai/vanilla";

const bundle = await build({
  stdin: {
    contents: 'export * from "./settings"; export * from "./game-settings";',
    resolveDir: fileURLToPath(new URL(".", import.meta.url)),
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const values = new Map([
  ["background", "#8899aa"],
  ["pocketWidth", "315"],
  ["pocketSize", "130"],
  ["renderQuality", "125"],
  ["rasterQuality", "200"],
  ["rasterTarget", "192"],
]);
let failWrite = false;
globalThis.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem(key, value) {
    if (failWrite) throw new Error("storage full");
    values.set(key, value);
  },
  removeItem: (key) => values.delete(key),
};
// Atoms initialize against localStorage at module evaluation; create a fresh
// module after installing the storage mock.
const api = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].text).toString("base64")
);
const store = createStore();
const initial = api.readGameSettings(store);
assert.equal(initial.background, "#8899aa");
assert.equal(initial.rasterQuality, 200);
assert.equal(initial.rasterTarget, 192);
assert.equal(initial.renderQuality, 125);
assert.equal(initial.pixelAlignDrag, false);
assert.equal(initial.pocketSize, 120);
assert.equal(initial.overlapEffect, "shadow");
assert.equal(initial.snapTolerance, 35);
assert.equal(initial.angleTolerance, 10);
assert.equal(initial.rotationGesture, "single");
const methods = [
  ["background", "setBackground", "#123456"],
  ["pocketEnabled", "setPocketEnabled", false],
  ["pocketSize", "setPocketSize", 125],
  ["renderQuality", "setRenderQuality", 100],
  ["pixelAlignDrag", "setPixelAlignDrag", true],
  ["rasterQuality", "setRasterQuality", 300],
  ["rasterTarget", "setRasterTarget", 256],
  ["rasterBudget", "setRasterBudget", 48],
  ["touchTolerance", "setTouchTolerance", 12],
  ["mouseTolerance", "setMouseTolerance", 7],
  ["snapTolerance", "setSnapTolerance", 40],
  ["angleTolerance", "setAngleTolerance", 0],
  ["rotationGesture", "setRotationGesture", "double"],
  ["overlapEffect", "setOverlapEffect", "off"],
];
const calls = [];
const engine = Object.fromEntries(
  methods.map(([, method]) => [method, (value) => calls.push([method, value])]),
);
const unbind = api.bindGameSettings(store, engine, initial);
assert.deepEqual(calls, [], "initial subscription must not rebuild engine");
for (const [key, method, value] of methods) {
  store.set(api.settings[key], value);
  assert.deepEqual(calls.at(-1), [method, value]);
  const count = calls.length;
  store.set(api.settings[key], value);
  assert.equal(calls.length, count, "no redundant engine update");
}
store.set(api.changePocketSizeAtom, { value: 110, sidePitch: 70 });
assert.equal(store.get(api.settings.pocketColumns), 4);
assert.deepEqual(calls.at(-1), ["setPocketSize", 110]);
store.set(api.changePocketSizeAtom, { value: 120, sidePitch: 40 });
assert.equal(store.get(api.settings.pocketColumns), 4);
failWrite = true;
store.set(api.settings.pocketSize, 115);
assert.deepEqual(calls.at(-1), ["setPocketSize", 115]);
assert.equal(store.get(api.settingsWriteErrors), 1);
failWrite = false;
unbind();
const count = calls.length;
store.set(api.settings.background, "#ffffff");
assert.equal(calls.length, count, "destroyed game must not receive updates");
console.log(
  "Synchronous engine settings, live subscriptions, legacy pocket columns and cleanup passed",
);
