import assert from "node:assert/strict";
import { collectionSummaries, imageCollection } from "./collections.ts";

const images = [
  { id: "builtin:forest", builtin: true, category: "kids" },
  { id: "builtin:classic", builtin: true },
  { id: "builtin:japan", builtin: true, category: "nature" },
  { id: "a", surpriseNumber: 1, surpriseMode: "hidden" },
  { id: "z", name: "Image" },
  { id: "b", name: "Image" },
];
assert.deepEqual(images.map(imageCollection), [
  "kids",
  "nature",
  "nature",
  "custom",
  "custom",
  "custom",
]);
const completed = new Set(["builtin:classic", "z", "z", "missing"]);
const summary = collectionSummaries(images, completed);
assert.deepEqual(
  summary.map(({ id, total, completed }) => [id, completed, total]),
  [
    ["kids", 0, 1],
    ["nature", 1, 2],
    ["custom", 1, 3],
  ],
);
assert.equal(summary[2].cover.id, "b");
assert.equal(
  collectionSummaries([...images].reverse(), completed)[2].cover.id,
  "b",
);
assert.equal(collectionSummaries([images[3]], completed)[2].cover.id, "a");
assert.equal(collectionSummaries([], completed)[2].cover, undefined);
console.log(
  "Collections use stable IDs, distinct completed images and safe covers",
);
