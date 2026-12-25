import assert from "node:assert/strict";
import { gridsFor } from "../src/grid.ts";
import { createWorkspace } from "../src/workspace.ts";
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
      pad = 0.33 * Math.min(pw, ph);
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
