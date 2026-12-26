import assert from "node:assert/strict";
import { createWorkspace } from "../src/workspace.ts";
import { viewportMargins } from "../src/camera.ts";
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

for (const [width, height, cols, rows] of [
  [6144, 1, 1000, 1],
  [1, 6144, 1, 1000],
  [4096, 3072, 40, 25],
]) {
  const view = { x: 390, y: 740 };
  const margins = viewportMargins(width, height, view);
  const w = width / cols,
    h = height / rows;
  const pad = 0.33 * Math.min(w, h);
  const space = createWorkspace(width, height, cols, rows, pad, margins);
  const groups = space.scatter();
  assert.equal(groups.length, cols * rows);
  const boxes = groups.map((g, id) => {
    const x = g.x + (id % cols) * w,
      y = g.y + Math.floor(id / cols) * h;
    const px = cols > 1 ? pad : 0,
      py = rows > 1 ? pad : 0;
    const box = {
      left: x - px,
      top: y - py,
      right: x + w + px,
      bottom: y + h + py,
    };
    assert.ok(box.left >= space.left - 1e-8 && box.right <= space.right + 1e-8);
    assert.ok(box.top >= space.top - 1e-8 && box.bottom <= space.bottom + 1e-8);
    assert.ok(
      box.right <= 1e-8 ||
        box.left >= width - 1e-8 ||
        box.bottom <= 1e-8 ||
        box.top >= height - 1e-8,
    );
    return box;
  });
  for (let i = 0; i < boxes.length; i++)
    for (let j = 0; j < i; j++) {
      const a = boxes[i],
        b = boxes[j];
      assert.ok(
        a.right <= b.left + 1e-8 ||
          b.right <= a.left + 1e-8 ||
          a.bottom <= b.top + 1e-8 ||
          b.bottom <= a.top + 1e-8,
      );
    }
  assert.equal(space.expand({ x: 0, y: 0 }), false);
  assert.deepEqual(space.margins, margins);
  const original = JSON.stringify(groups);
  const restored = createWorkspace(
    width,
    height,
    cols,
    rows,
    pad,
    space.margins,
  );
  for (const g of groups) restored.clamp(g);
  assert.equal(JSON.stringify(groups), original);
}
console.log(
  "Dynamic scatter: extreme aspect ratios, nonoverlapping positions, stable restored margins passed",
);
