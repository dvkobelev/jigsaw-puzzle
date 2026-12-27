import assert from "node:assert/strict";
import { swipeLibraryTab } from "./library-navigation.ts";
assert.equal(swipeLibraryTab("gallery", -120, 10), "parties");
assert.equal(swipeLibraryTab("parties", 120, 10), "gallery");
assert.equal(swipeLibraryTab("gallery", -45, 0), "gallery");
assert.equal(swipeLibraryTab("gallery", -100, 120), "gallery");
assert.equal(swipeLibraryTab("parties", 15, 200), "parties");
assert.equal(swipeLibraryTab("gallery", 100, 0), "gallery");
assert.equal(swipeLibraryTab("parties", -100, 0), "parties");
console.log(
  "Library swipe direction, threshold and vertical-scroll priority passed",
);
