import assert from "node:assert/strict";
import { test } from "node:test";
import {
  angleOf,
  groupBounds,
  imagePoint,
  nextAngle,
  rotateAround,
  turn,
  worldPoint,
  worldRect,
} from "./pose.ts";
import { connect } from "./assembly.ts";
import { createWorkspace } from "./workspace.ts";
import { assemblyProgress, puzzleSolved } from "./progress.ts";
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
test("arbitrary initial angle advances clockwise to exact quarter turns", () => {
  let a = (37 * Math.PI) / 180;
  for (const expected of [turn, 2 * turn, 3 * turn, 0, turn]) {
    a = nextAngle(a);
    assert.equal(a, expected);
  }
  assert.equal(nextAngle((359 * Math.PI) / 180), 0);
});
test("rotation keeps pivot stable and inverts world coordinates", () => {
  const g = { x: 50, y: 60, ids: [0, 1] };
  const pivot = { x: 100, y: 50 };
  const before = worldPoint(g, pivot.x, pivot.y);
  rotateAround(g, pivot, turn);
  const after = worldPoint(g, pivot.x, pivot.y);
  close(before.x, after.x);
  close(before.y, after.y);
  const point = worldPoint(g, 150, 25);
  const local = imagePoint(g, point.x, point.y);
  close(local.x, 150);
  close(local.y, 25);
  const b = groupBounds(g, 2, 100, 100);
  close(b.right - b.left, 100);
  close(b.bottom - b.top, 200);
  const rect = worldRect(g, 0, 0, 200, 100);
  close(rect.width, 100);
  close(rect.height, 200);
  assert.equal(angleOf(g), turn);
});
test("only equal orientations join; corners only anchor upright", () => {
  const a = { x: 20, y: 30, ids: [0], angle: turn };
  const b = { x: 20, y: 30, ids: [1], angle: 0 };
  const owner = [a, b];
  const rest = [b];
  const neighbors = [[1], [0]];
  assert.deepEqual(
    connect(a, rest, owner, neighbors, 2, 1, 1, () => true),
    [],
  );
  b.angle = turn;
  assert.equal(
    connect(a, rest, owner, neighbors, 2, 1, 1, () => true).length,
    2,
  );
  assert.equal(a.ids.length, 2);
  a.x = a.y = 0;
  connect(a, [], owner, neighbors, 2, 1, 1, () => true);
  assert.ok(!a.locked);
  assert.ok(!puzzleSolved([a], 2, true));
  assert.equal(assemblyProgress([a], 2, true), 0);
  a.angle = 0;
  connect(a, [], owner, neighbors, 2, 1, 1, () => true);
  assert.ok(a.locked);
  assert.ok(puzzleSolved([a], 2, true));
  assert.equal(assemblyProgress([a], 2, true), 1);
});
test("rotated panoramic group fits workspace and clamp is idempotent", () => {
  const g = { x: 1000000, y: -1000000, ids: [0, 1, 2], angle: turn };
  const space = createWorkspace(3000, 100, 3, 1, 10, true);
  space.clamp(g);
  const b = groupBounds(g, 3, 1000, 100);
  assert.ok(b.left >= space.left - 1e-8 && b.right <= space.right + 1e-8);
  assert.ok(b.top >= space.top - 1e-8 && b.bottom <= space.bottom + 1e-8);
  const snapshot = JSON.stringify(g);
  space.clamp(g);
  assert.equal(JSON.stringify(g), snapshot);
});
