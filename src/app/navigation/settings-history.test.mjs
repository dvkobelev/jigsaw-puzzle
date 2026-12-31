import assert from "node:assert/strict";
import { settingsHistory, isSettingsEntry } from "./settings-history.ts";

const initial = { unrelated: 1 };
let entries = [initial];
let index = 0;
let backCalls = 0;
let open = false;
const history = {
  get state() {
    return entries[index];
  },
  pushState(state) {
    entries.splice(index + 1);
    entries.push(state);
    index++;
  },
  back() {
    backCalls++;
  },
};
const navigation = settingsHistory(history, (value) => {
  open = value;
});
navigation.open();
navigation.open();
assert.equal(entries.length, 2);
assert.equal(history.state.unrelated, 1);
assert.ok(isSettingsEntry(history.state));
assert.equal(open, true);
navigation.close();
navigation.close();
assert.equal(backCalls, 1);
assert.equal(open, true);
index--;
navigation.pop(history.state);
assert.equal(open, false);
assert.deepEqual(history.state, initial);
index++;
navigation.pop(history.state);
assert.equal(open, true);
index--;
navigation.pop(history.state);
assert.equal(open, false);
navigation.open();
assert.equal(entries.length, 2);
assert.equal(open, true);
const restricted = settingsHistory(
  {
    state: null,
    pushState() {
      throw new Error("blocked");
    },
    back() {
      assert.fail("No history entry");
    },
  },
  (value) => {
    open = value;
  },
);
restricted.open();
assert.equal(open, true);
restricted.close();
assert.equal(open, false);
assert.equal(isSettingsEntry(null), false);
