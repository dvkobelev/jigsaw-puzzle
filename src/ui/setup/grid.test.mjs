import assert from "node:assert/strict";
import { gridsFor, paintGrid } from "./grid.ts";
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

const dividers = [];
const ctx = {
  fillStyle: "original",
  save() {},
  restore() {
    this.fillStyle = "original";
  },
  fillRect(...rect) {
    dividers.push({ rect, color: this.fillStyle });
  },
};
paintGrid(ctx, 960, 720, 38, 26, "#e4e9e5");
assert.equal(dividers.length, 37 + 25);
assert.deepEqual(dividers[0], { rect: [25, 0, 1, 720], color: "#e4e9e5" });
assert.deepEqual(dividers[37].rect, [0, 27, 960, 1]);
assert.ok(dividers.every(({ rect }) => rect.every(Number.isInteger)));
assert.equal(ctx.fillStyle, "original");
dividers.length = 0;
paintGrid(ctx, 960, 720, 7, 5, "#e4e9e5", 2);
assert.equal(dividers.length, 10);
assert.equal(dividers[0].rect[2], 2);
assert.equal(dividers[6].rect[3], 2);
dividers.length = 0;
paintGrid(ctx, 100, 1, 100, 1, "#e4e9e5");
assert.equal(dividers.length, 0);
paintGrid(ctx, 100, 100, 1, 1, "#e4e9e5");
assert.equal(dividers.length, 0);
console.log(
  "Preview grid draws crisp background-colored dividers at display resolution",
);
