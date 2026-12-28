import assert from "node:assert/strict";
import { gridsFor, paintGridRelief } from "./grid.ts";
import { createWorkspace } from "../../engine/board/workspace.ts";
for (const [w, h] of [
  [4096, 3072],
  [1, 1],
  [10, 100],
  [6144, 1],
  [1, 6144],
  [500, 1000],
  [6000, 400],
  [100, 100],
]) {
  const layouts = gridsFor(w, h);
  assert(layouts.length);
  for (const grid of layouts) {
    assert(grid.count <= 1000);
    assert(grid.cols <= w && grid.rows <= h);
    assert(grid.count === grid.cols * grid.rows);
    const pw = w / grid.cols,
      ph = h / grid.rows,
      pad = 0.38 * Math.min(pw, ph);
    const padX = grid.cols > 1 ? pad : 0,
      padY = grid.rows > 1 ? pad : 0;
    const space = createWorkspace(w, h, grid.cols, grid.rows, pad);
    let groups = space.scatter();
    assert.equal(groups.length, grid.count);
    for (const g of groups) {
      const id = g.ids[0],
        x = g.x + (id % grid.cols) * pw,
        y = g.y + Math.floor(id / grid.cols) * ph;
      assert(Number.isFinite(x) && Number.isFinite(y));
      assert(
        x + pw + padX <= 1e-8 ||
          x - padX >= w - 1e-8 ||
          y + ph + padY <= 1e-8 ||
          y - padY >= h - 1e-8,
      );
    }
    assert(
      space.frameComplete([
        { x: 0, y: 0, ids: groups.flatMap((g) => g.ids).filter(space.isEdge) },
      ]),
    );
  }
}
console.log("Adaptive grids and extreme aspect ratios passed");

const childPresets = (w, h) =>
  gridsFor(w, h).filter(({ target }) => [24, 35, 48].includes(target));
assert.deepEqual(
  childPresets(1448, 1086).map(({ value, target, count }) => [
    value,
    target,
    count,
  ]),
  [
    ["6×4", 24, 24],
    ["7×5", 35, 35],
    ["8×6", 48, 48],
  ],
);
assert.deepEqual(
  childPresets(1086, 1448).map(({ value, target }) => [value, target]),
  [
    ["4×6", 24],
    ["5×7", 35],
    ["6×8", 48],
  ],
);
assert.equal(gridsFor(1, 1)[0].target, 4);
console.log("35-piece preset and consistent color identities passed");

const relief = [];
const ctx = {
  globalAlpha: 1,
  save() {},
  restore() {
    this.globalAlpha = 1;
  },
  createLinearGradient(...axis) {
    return {
      axis,
      stops: [],
      addColorStop(...stop) {
        this.stops.push(stop);
      },
    };
  },
  fillRect(...rect) {
    relief.push({ rect, gradient: this.fillStyle, alpha: this.globalAlpha });
  },
};
paintGridRelief(ctx, 960, 720, 38, 26);
assert.equal(relief.length, 37 + 25);
assert.equal(relief[0].rect[2], 5);
assert.equal(relief[0].gradient.stops.length, 4);
assert.equal(relief[0].alpha, 1);
assert.deepEqual(relief[37].gradient.axis, [
  0,
  720 / 26 - 2.5,
  0,
  720 / 26 + 2.5,
]);
assert.equal(ctx.globalAlpha, 1);
relief.length = 0;
paintGridRelief(ctx, 100, 1, 100, 1);
assert.equal(relief.length, 99);
assert.equal(relief[0].rect[2], 0.3);
assert.equal(relief[0].alpha, 0.125);
relief.length = 0;
paintGridRelief(ctx, 100, 100, 1, 1);
assert.equal(relief.length, 0);
console.log("Preview relief follows the grid and fades on dense layouts");
