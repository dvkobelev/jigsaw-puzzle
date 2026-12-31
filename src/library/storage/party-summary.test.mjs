import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("./party-summary.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  write: false,
});
const { latestActiveParties, latestActiveParty, partyDisplayPercent } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].text).toString("base64")
  );
const base = { imageId: "image", cols: 10, rows: 10, progressVersion: 2 };
const old = { ...base, id: "old", updatedAt: 1, progress: 50 };
const latest = { ...base, id: "latest", updatedAt: 2, progress: 0 };
const complete = { ...base, id: "complete", updatedAt: 3, progress: 99 };
const other = { ...old, imageId: "other" };
assert.equal(
  latestActiveParties([complete, old, other, latest]).get("image"),
  latest,
);
assert.equal(latestActiveParties([latest, old]).get("image"), latest);
assert.equal(latestActiveParties([complete]).size, 0);
assert.equal(latestActiveParties([other, latest]).get("other"), other);
assert.equal(partyDisplayPercent(latest), 0);
assert.equal(partyDisplayPercent(old), 51);
assert.equal(partyDisplayPercent(complete), 100);
assert.equal(
  partyDisplayPercent({ ...base, cols: 40, rows: 25, progress: 998 }),
  99,
);
console.log(
  "Most recently updated unfinished party and rounded display progress passed",
);

const newerOther = { ...other, updatedAt: 4 };
assert.equal(
  latestActiveParty([complete, old, latest, newerOther]),
  newerOther,
);
assert.equal(
  latestActiveParty([newerOther, complete, old, latest], new Set(["image"])),
  latest,
);
assert.equal(latestActiveParty([complete]), undefined);
assert.equal(latestActiveParty([latest], new Set()), undefined);
