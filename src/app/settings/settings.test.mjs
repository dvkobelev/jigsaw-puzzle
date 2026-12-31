import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createStore } from "jotai/vanilla";

const bundled = await build({
  entryPoints: [fileURLToPath(new URL("settings.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const moduleUrl =
  "data:text/javascript;base64," +
  Buffer.from(bundled.outputFiles[0].text).toString("base64");

const values = new Map(
  Object.entries({
    surpriseImport: "true",
    background: "#8899aa",
    touchTolerance: "0",
    mouseTolerance: "12",
    snapTolerance: "40",
    angleTolerance: "9",
    rotationGesture: "double",
    pocketEnabled: "false",
    pocketMode: "right",
    pocketWidth: "315",
    pocketColumns: "3",
    pocketSize: "130",
    rasterQuality: "200",
    rasterBudget: "48",
  }),
);
let writes = 0;
let readBlocked = false;
let writeBlocked = false;
globalThis.localStorage = {
  getItem(key) {
    if (readBlocked) throw new Error("storage unavailable");
    return values.get(key) ?? null;
  },
  setItem(key, value) {
    if (writeBlocked) throw new Error("storage full");
    writes++;
    values.set(key, value);
  },
  removeItem(key) {
    values.delete(key);
  },
};

const { settings, settingsWriteErrors } = await import(moduleUrl);
const store = createStore();
const expected = {
  surpriseImport: "mosaic",
  background: "#8899aa",
  edgeGuard: 0,
  touchTolerance: 0,
  mouseTolerance: 12,
  snapTolerance: 40,
  angleTolerance: 9,
  rotationGesture: "double",
  pocketEnabled: false,
  pocketMode: "right",
  legacyPocketWidth: 315,
  pocketColumns: 3,
  pocketSize: 120,
  renderQuality: 0,
  pixelAlignDrag: false,
  rasterQuality: 200,
  rasterTarget: 128,
  rasterBudget: 48,
};
const subscriptions = [];
for (const [key, expectedValue] of Object.entries(expected)) {
  // Before mount: must never expose the default when a saved value exists.
  assert.equal(store.get(settings[key]), expectedValue, key);
  subscriptions.push(store.sub(settings[key], () => {}));
  assert.equal(store.get(settings[key]), expectedValue, key);
}
assert.equal(
  writes,
  0,
  "initialization and subscription do not rewrite old storage",
);

store.set(settings.surpriseImport, "hidden");
store.set(settings.background, "#123456");
store.set(settings.pocketEnabled, true);
store.set(settings.pocketColumns, 4);
store.set(settings.touchTolerance, 8);
store.set(settings.angleTolerance, 0);
store.set(settings.rotationGesture, "single");
store.set(settings.overlapEffect, "both");
store.set(settings.renderQuality, 100);
store.set(settings.pixelAlignDrag, true);
store.set(settings.edgeGuard, 24);
store.set(settings.rasterTarget, 256);
assert.equal(values.get("surpriseImport"), "hidden");
assert.equal(values.get("background"), "#123456");
assert.equal(values.get("pocketEnabled"), "true");
assert.equal(values.get("pocketColumns"), "4");
assert.equal(values.get("touchTolerance"), "8");
assert.equal(values.get("angleTolerance"), "0");
assert.equal(values.get("rotationGesture"), "single");
assert.equal(values.get("overlapEffect"), "shadow");
assert.equal(store.get(settings.pocketColumns), 4);
assert.equal(values.get("renderQuality"), "100");
assert.equal(values.get("edgeGuard"), "24");
assert.equal(values.get("rasterTarget"), "256");
assert.equal(values.get("pixelAlignDrag"), "true");
assert.equal(writes, 12);
assert.equal(store.get(settingsWriteErrors), 0);

writeBlocked = true;
store.set(settings.pocketSize, 115);
assert.equal(
  store.get(settings.pocketSize),
  115,
  "storage failure must not block settings",
);
assert.equal(values.get("pocketSize"), "130");
assert.equal(store.get(settingsWriteErrors), 1);
store.set(settings.pocketSize, 120);
assert.equal(store.get(settingsWriteErrors), 2);
writeBlocked = false;
for (const unsubscribe of subscriptions) unsubscribe();

values.set("overlapEffect", "relief"); // old preference
const reloaded = (await import(moduleUrl + "#reload")).settings;
const reloadStore = createStore();
assert.equal(reloadStore.get(reloaded.background), "#123456");
assert.equal(reloadStore.get(reloaded.surpriseImport), "hidden");
assert.equal(reloadStore.get(reloaded.pocketColumns), 4);
assert.equal(reloadStore.get(reloaded.pocketSize), 120);
assert.equal(values.has("pocketSizeAdjustment"), false);
assert.equal(reloadStore.get(reloaded.overlapEffect), "shadow");
assert.equal(reloadStore.get(reloaded.renderQuality), 100);
assert.equal(reloadStore.get(reloaded.pixelAlignDrag), true);
assert.equal(reloadStore.get(reloaded.edgeGuard), 24);
assert.equal(reloadStore.get(reloaded.rasterTarget), 256);

values.set("background", "invalid");
values.set("touchTolerance", "invalid");
values.set("rasterBudget", "999");
values.set("rasterTarget", "999");
values.set("renderQuality", "999");
values.set("edgeGuard", "999");
values.set("overlapEffect", "invalid");
values.delete("pocketColumns");
const invalid = (await import(moduleUrl + "#invalid")).settings;
const invalidStore = createStore();
assert.equal(invalidStore.get(invalid.background), "#eceeeb");
assert.equal(invalidStore.get(invalid.touchTolerance), 8);
assert.equal(invalidStore.get(invalid.rasterBudget), 0);
assert.equal(invalidStore.get(invalid.rasterTarget), 128);
assert.equal(invalidStore.get(invalid.renderQuality), 0);
assert.equal(invalidStore.get(invalid.edgeGuard), 0);
assert.equal(invalidStore.get(invalid.overlapEffect), "shadow");
assert.equal(invalidStore.get(invalid.pocketColumns), 0);
assert.equal(invalidStore.get(invalid.legacyPocketWidth), 315);

values.set("pocketSize", "110");
const migrated = (await import(moduleUrl + "#pocket-migration")).settings;
const migratedStore = createStore();
assert.equal(migratedStore.get(migrated.pocketSize), 100);
migratedStore.set(migrated.pocketSize, 125);
assert.equal(values.get("pocketSizeAdjustment"), "125");
assert.equal(values.get("pocketSize"), "110");
const newScale = (await import(moduleUrl + "#pocket-new")).settings;
assert.equal(createStore().get(newScale.pocketSize), 125);
values.delete("pocketSizeAdjustment");
values.delete("pocketSize");
const defaultScale = (await import(moduleUrl + "#pocket-default")).settings;
assert.equal(createStore().get(defaultScale.pocketSize), 100);

readBlocked = true;
const unavailable = (await import(moduleUrl + "#blocked")).settings;
const unavailableStore = createStore();
assert.equal(unavailableStore.get(unavailable.background), "#eceeeb");
assert.equal(unavailableStore.get(unavailable.pocketEnabled), true);
assert.equal(unavailableStore.get(unavailable.pocketMode), "auto");
console.log(
  "Settings: synchronous initial reads, legacy keys, reload, validation and storage failures passed",
);
