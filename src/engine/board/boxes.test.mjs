import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assignBox,
  boxAt,
  boxTranslation,
  drawnBox,
  groupBounds,
  resizeBox,
  restoreBoxes,
  unionBounds,
  boxBounds,
} from "./boxes.ts";

const workspace = { left: -100, top: -100, right: 300, bottom: 300 };
const box = { id: "a", x: 10, y: 20, width: 100, height: 100 };
test("box geometry clamps to workspace and preserves the layout of its members", () => {
  assert.deepEqual(
    drawnBox({ x: 340, y: 80 }, { x: 250, y: 30 }, 20, workspace),
    { x: 210, y: 30, width: 90, height: 50 },
  );
  const occupied = unionBounds(
    boxBounds(box),
    groupBounds({ ids: [0, 1], x: 90, y: 90 }, 4, 25, 25, 5),
  );
  assert.deepEqual(boxTranslation({ x: 300, y: -300 }, occupied, workspace), {
    x: 155,
    y: -120,
  });
  assert.deepEqual(
    resizeBox(box, { x: -99, y: -99 }, 20, workspace, [{ x: 80, y: 90 }]),
    { ...box, width: 70, height: 70 },
  );
});
test("membership changes only by assignment, and old saves are accepted", () => {
  const groups = [
    { ids: [0], x: 0, y: 0, locked: true, boxId: "a" },
    { ids: [1], x: 0, y: 0, inPocket: true, boxId: "a" },
    { ids: [2], x: 0, y: 0, boxId: "missing" },
    { ids: [3], x: 0, y: 0, boxId: "a" },
  ];
  const restored = restoreBoxes(
    [box, box, { ...box, id: "b", width: -1 }],
    groups,
    workspace,
  );
  assert.deepEqual(restored, [box]);
  assert.deepEqual(
    groups.map((g) => g.boxId),
    [undefined, undefined, undefined, "a"],
  );
  assert.equal(boxAt([box, { ...box, id: "b" }], { x: 50, y: 50 }).id, "b");
  assignBox(groups[0], restored, { x: 50, y: 50 });
  assignBox(groups[1], restored, { x: 50, y: 50 });
  assignBox(groups[2], restored, { x: 50, y: 50 });
  assignBox(groups[3], restored, { x: 150, y: 50 });
  assert.deepEqual(
    groups.map((g) => g.boxId),
    [undefined, undefined, "a", undefined],
  );
  assert.deepEqual(restoreBoxes(undefined, groups, workspace), []);
  assert(groups.every((g) => !g.boxId));
});
