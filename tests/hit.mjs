import assert from "node:assert/strict";
import {
  pickGroup,
  validTouchTolerance,
  validMouseTolerance,
} from "../src/hit.ts";
const groups = [
  { x: 0, y: 0, ids: [0] },
  { x: 30, y: 0, ids: [1] },
];
const tiles = [
  { x: 0, y: 0, path: { radius: 10 } },
  { x: 0, y: 0, path: { radius: 10 } },
];
const ctx = {
  lineWidth: 1,
  lineCap: "butt",
  lineJoin: "miter",
  save() {},
  restore() {},
  isPointInPath(path, x, y) {
    return Math.hypot(x - 10, y - 10) <= path.radius;
  },
  isPointInStroke(path, x, y) {
    return (
      Math.abs(Math.hypot(x - 10, y - 10) - path.radius) <= this.lineWidth / 2
    );
  },
};
const pick = (x, y, tol = 8, visible = () => true) =>
  pickGroup(ctx, groups, tiles, visible, x, y, 20, 20, 0, tol);
assert.equal(
  pick(18, 10),
  groups[0],
  "exact lower hit beats a nearby top candidate",
);
assert.equal(pick(22, 10), groups[0], "nearest contour wins");
assert.equal(pick(28, 10), groups[1]);
assert.equal(pick(25, 10), groups[1], "ties prefer topmost group");
assert.equal(pick(22, 10, 0), undefined, "disabled tolerance");
assert.equal(pick(22, 10, 1), undefined, "outside tolerance");
assert.equal(
  pick(28, 10, 8, (g) => g === groups[0]),
  groups[0],
  "hidden candidate skipped",
);
groups[0].locked = true;
assert.equal(pick(22, 10), groups[1], "locked candidate skipped");
assert.equal(validTouchTolerance(-5), 0);
assert.equal(validTouchTolerance(30), 24);
assert.equal(validTouchTolerance(undefined), 8);
console.log(
  "Touch hit exact priority, nearest contour, filtering and zero tolerance passed",
);

assert.equal(validMouseTolerance(undefined), 3);
assert.equal(validMouseTolerance(0), 0);
assert.equal(validMouseTolerance(-1), 0);
assert.equal(validMouseTolerance(99), 24);
groups[0].locked = false;
assert.equal(pick(22, 10, validMouseTolerance(undefined)), groups[0]);
assert.equal(pick(22, 10, validMouseTolerance(0)), undefined);
