import assert from "node:assert/strict";
import { collectionSummaries, imageCollection } from "./collections.ts";

const images = [
  { id: "builtin:forest", builtin: true, category: "kids" },
  { id: "builtin:classic", builtin: true },
  { id: "builtin:japan", builtin: true, category: "nature" },
  { id: "builtin:amsterdam-canal", builtin: true, category: "architecture" },
  { id: "a", surpriseNumber: 1, surpriseMode: "hidden" },
  { id: "z", name: "Image" },
  { id: "b", name: "Image" },
];
assert.deepEqual(images.map(imageCollection), [
  "kids",
  "nature",
  "nature",
  "architecture",
  "custom",
  "custom",
  "custom",
]);
const completed = new Set([
  "builtin:classic",
  "builtin:amsterdam-canal",
  "z",
  "z",
  "missing",
]);
const summary = collectionSummaries(images, completed);
assert.deepEqual(
  summary.map(({ id, total, completed }) => [id, completed, total]),
  [
    ["kids", 0, 1],
    ["nature", 1, 2],
    ["architecture", 1, 1],
    ["custom", 1, 3],
  ],
);
const custom = (summaries) => summaries.find(({ id }) => id === "custom");
assert.equal(
  summary.find(({ id }) => id === "architecture").cover.id,
  "builtin:amsterdam-canal",
);
assert.equal(custom(summary).cover.id, "b");
assert.equal(
  custom(collectionSummaries([...images].reverse(), completed)).cover.id,
  "b",
);
assert.equal(custom(collectionSummaries([images[4]], completed)).cover.id, "a");
assert.equal(custom(collectionSummaries([], completed)).cover, undefined);
console.log(
  "Collections use stable IDs, distinct completed images and safe covers",
);
