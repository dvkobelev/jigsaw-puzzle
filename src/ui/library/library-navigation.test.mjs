import assert from "node:assert/strict";
import { libraryTabAt, libraryTabIndex } from "./library-navigation.ts";
assert.equal(libraryTabIndex("gallery"), 0);
assert.equal(libraryTabIndex("parties"), 1);
assert.equal(libraryTabAt(0), "gallery");
assert.equal(libraryTabAt(1), "parties");
console.log("Library tab and carousel snap mapping passed");
