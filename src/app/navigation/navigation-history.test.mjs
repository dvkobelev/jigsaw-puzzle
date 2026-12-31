import assert from "node:assert/strict";
import {
  navigationHistory,
  readRoute,
  routeStack,
  rootRoute,
} from "./navigation-history.ts";

function fixture(initial = { unrelated: 1 }) {
  const entries = [initial];
  let index = 0;
  let pending;
  let popped;
  const history = {
    get state() {
      return entries[index];
    },
    pushState(state) {
      entries.splice(index + 1);
      entries.push(state);
      index++;
    },
    replaceState(state) {
      entries[index] = state;
    },
    go(delta) {
      assert.equal(pending, undefined, "only one traversal at a time");
      pending = delta;
    },
  };
  const nav = navigationHistory(history, (route) => {
    popped = route;
  });
  function traverse(delta = pending) {
    assert.ok(delta);
    index += delta;
    assert.ok(index >= 0 && index < entries.length);
    pending = undefined;
    nav.pop(history.state);
  }
  return {
    nav,
    history,
    entries,
    traverse,
    get index() {
      return index;
    },
    get pending() {
      return pending;
    },
    get popped() {
      return popped;
    },
  };
}
const collection = { tab: "gallery", collection: "nature" };
const parties = { ...collection, tab: "parties" };
const setup = { ...collection, detail: { kind: "setup", id: "image" } };
const game = { ...collection, detail: { kind: "game", id: "party" } };
const settings = { ...game, dialog: { kind: "settings" } };
assert.deepEqual(routeStack(settings), [rootRoute, collection, game, settings]);

const f = fixture();
f.nav.sync(rootRoute);
f.nav.sync(collection);
f.nav.sync(setup);
f.nav.sync(game);
assert.equal(f.entries.length, 3, "starting the game replaces setup");
f.nav.sync(settings);
f.nav.sync(settings);
assert.equal(f.entries.length, 4, "one entry per dialog");
assert.equal(f.history.state.unrelated, 1);
f.traverse(-1);
assert.deepEqual(f.popped, game, "Back closes settings");
f.traverse(1);
assert.deepEqual(f.popped, settings, "Forward reopens settings");
f.nav.sync(game);
assert.equal(f.pending, -1);
f.traverse();
assert.deepEqual(readRoute(f.history.state), game);
f.traverse(-1);
assert.deepEqual(f.popped, collection, "Back returns to the source collection");
f.traverse(-1);
assert.deepEqual(f.popped, rootRoute);

f.nav.sync(collection);
f.nav.sync(parties);
f.nav.sync(collection);
f.traverse();
assert.equal(f.index, 1);
f.nav.sync(parties);
assert.equal(f.entries.length, 3, "switching tabs does not accumulate history");
f.nav.sync({ ...parties, detail: { kind: "game", id: "another" } });
f.traverse(-1);
assert.deepEqual(f.popped, parties);
f.traverse(-1);
assert.deepEqual(f.popped, collection);

// Explicit home/collection exit traverses the old entries rather than leaving
// a dead game screen behind it. The latest UI action wins during traversal.
f.nav.sync(game);
f.nav.sync(rootRoute);
f.nav.sync({ tab: "gallery", collection: "custom" });
assert.equal(f.pending, -2);
f.traverse();
assert.equal(f.index, 1);
assert.deepEqual(readRoute(f.history.state), {
  tab: "gallery",
  collection: "custom",
});
f.nav.sync(rootRoute);
f.traverse();
assert.equal(f.index, 0);

// Ordinary reload can collapse the previous view, while a restored update
// can synchronize to exactly the same party without adding another entry.
f.nav.sync(game);
const length = f.entries.length;
f.nav.sync(game);
assert.equal(f.entries.length, length);
f.nav.sync(rootRoute);
f.traverse();
assert.equal(f.index, 0);

assert.deepEqual(readRoute({ __jigsawSettings: true }), {
  ...rootRoute,
  dialog: { kind: "settings" },
});
assert.deepEqual(readRoute(null), rootRoute);
const restricted = navigationHistory(
  {
    state: null,
    pushState() {
      throw new Error("blocked");
    },
    replaceState() {
      throw new Error("blocked");
    },
    go() {
      assert.fail("not managed");
    },
  },
  () => {},
);
assert.doesNotThrow(() => restricted.sync(collection));
console.log(
  "Screen hierarchy, dialog, tab, setup/game replacement, traversal and reload passed",
);
