import assert from "node:assert/strict";
import { createWorkspace, imageMargins } from "../src/workspace.ts";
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
          x - pad >= space.left - 1e-8 &&
            y - pad >= space.top - 1e-8 &&
            x + w + pad <= space.right + 1e-8 &&
            y + h + pad <= space.bottom + 1e-8,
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
  const margins = imageMargins(width, height);
  const w = width / cols,
    h = height / rows;
  const pad = 0.33 * Math.min(w, h);
  const space = createWorkspace(width, height, cols, rows, pad);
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
  assert.deepEqual(space.margins, margins);
  const original = JSON.stringify(groups);
  const restored = createWorkspace(width, height, cols, rows, pad);
  for (const g of groups) restored.clamp(g);
  assert.equal(JSON.stringify(groups), original);
}
console.log(
  "Fixed workspace scatter: extreme aspect ratios, nonoverlapping positions, stable restored margins passed",
);

// The dimensions depend solely on the image; groups outside older, larger
// bounds move just enough to fit without changing membership or orientation.
for (const [width, height] of [
  [1000, 1000],
  [4000, 1000],
  [1000, 4000],
  [6000, 1],
]) {
  const margins = imageMargins(width, height);
  assert.equal(margins.x, Math.sqrt(width * height));
  assert.equal(margins.y, margins.x);
  const pad = 0.1 * Math.min(width, height);
  const space = createWorkspace(width, height, 2, 2, pad);
  const groups = [
    { x: width * 100, y: -height * 100, ids: [1, 3] },
    { x: -width * 100, y: height * 100, ids: [0] },
    { x: 0, y: 0, ids: [2], locked: true },
  ];
  for (const g of groups) space.clamp(g);
  assert.deepEqual(groups[0].ids, [1, 3]);
  assert.ok(Math.abs(groups[0].x + width + pad - space.right) < 1e-8);
  assert.ok(Math.abs(groups[0].y - pad - space.top) < 1e-8);
  assert.ok(Math.abs(groups[1].x - pad - space.left) < 1e-8);
  assert.ok(Math.abs(groups[1].y + height / 2 + pad - space.bottom) < 1e-8);
  assert.deepEqual(groups[2], { x: 0, y: 0, ids: [2], locked: true });
  const clamped = JSON.stringify(groups);
  for (const g of groups) space.clamp(g);
  assert.equal(JSON.stringify(groups), clamped, "migration is idempotent");
}
console.log("Geometric margins and safe migration of existing groups passed");
