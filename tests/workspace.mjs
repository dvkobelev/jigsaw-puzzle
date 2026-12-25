import assert from "node:assert/strict";
import { createWorkspace } from "../src/workspace.ts";
for (const [width, height] of [
  [4096, 3072],
  [3000, 300],
  [300, 3000],
  [1, 1],
]) {
  for (const [cols, rows] of [
    [2, 2],
    [3, 2],
    [3, 3],
    [4, 3],
    [40, 25],
  ]) {
    const w = width / cols,
      h = height / rows,
      pad = 0.33 * Math.min(w, h);
    const space = createWorkspace(width, height, cols, rows, pad);
    for (let repeat = 0; repeat < 20; repeat++) {
      const groups = space.scatter();
      assert.equal(groups.length, cols * rows);
      for (const group of groups) {
        const id = group.ids[0],
          x = group.x + (id % cols) * w,
          y = group.y + Math.floor(id / cols) * h;
        assert(
          x - pad >= -width - 1e-8 &&
            y - pad >= -height - 1e-8 &&
            x + w + pad <= 2 * width + 1e-8 &&
            y + h + pad <= 2 * height + 1e-8,
        );
        assert(
          x + w + pad <= 1e-8 ||
            x - pad >= width - 1e-8 ||
            y + h + pad <= 1e-8 ||
            y - pad >= height - 1e-8,
        );
      }
      assert(!space.frameComplete(groups));
      assert(
        space.frameComplete([
          {
            x: 0,
            y: 0,
            ids: groups.flatMap((g) => g.ids).filter(space.isEdge),
          },
        ]),
      );
    }
  }
}
console.log("All scatter and edge checks passed");
