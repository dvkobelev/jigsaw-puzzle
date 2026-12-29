import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 600 },
    deviceScaleFactor: 1,
  });
  await page.goto(process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.evaluate(async () => {
    const { game } = await import("./src/engine/game.ts");
    document.body.innerHTML = "";
    const image = document.createElement("canvas");
    image.width = image.height = 800;
    image.getContext("2d").fillRect(0, 0, 800, 800);
    const base = document.createElement("canvas"),
      top = document.createElement("canvas");
    for (const c of [base, top]) {
      c.style.cssText =
        "position:absolute;inset:0;width:900px;height:600px;touch-action:none";
      document.body.append(c);
    }
    const groups = [
      {
        ids: Array.from({ length: 16 }, (_, i) => i).filter(
          (i) => ![5, 6, 10, 15].includes(i),
        ),
        x: 0,
        y: 0,
        locked: true,
      },
      { ids: [5], x: -20, y: -20, locked: false },
      { ids: [6], x: -50, y: -20, locked: false },
      { ids: [10], x: 140, y: 50, locked: false },
      { ids: [15], x: 0, y: 0, locked: false },
    ];
    let engine;
    function start(groups, boxes) {
      engine = game(
        base,
        top,
        image,
        4,
        4,
        123,
        groups,
        (groups, _f, _e, _p, _w, _a, boxes) => {
          window.snapshot = structuredClone({ groups, boxes });
        },
        false,
        undefined,
        4,
        { boxes, overlapEffect: "off" },
      );
      window.engine = engine;
    }
    window.reloadBoxes = () => {
      const { groups, boxes } = window.snapshot;
      engine.destroy();
      start(groups, boxes);
    };
    start(groups);
  });
  await page.waitForTimeout(100);
  const state = () => page.evaluate(() => window.snapshot);
  const world = (x, y) => ({ x: 168 + x * 0.705, y: 18 + y * 0.705 });
  const drag = async (x, y, x2, y2) => {
    const a = world(x, y),
      b = world(x2, y2);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(30);
  };
  await page.evaluate(() => window.engine.toggleBoxMode());
  await drag(215, 215, 525, 355);
  let snapshot = await state();
  assert.equal(snapshot.boxes.length, 1);
  const id = snapshot.boxes[0].id;
  assert.deepEqual(
    snapshot.groups.filter((g) => g.boxId === id).flatMap((g) => g.ids),
    [5, 6],
  );
  const b = snapshot.boxes[0];
  await drag(b.x, b.y, b.x + 90, b.y + 80);
  const moved = await state();
  assert(Math.abs(moved.boxes[0].x - b.x - 90) < 0.01);
  assert(Math.abs(moved.groups.find((g) => g.ids[0] === 5).x - 70) < 0.01);
  assert.equal(moved.groups.find((g) => g.ids[0] === 10).x, 140);
  const r = moved.boxes[0];
  await drag(
    r.x + r.width,
    r.y + r.height,
    r.x + r.width + 40,
    r.y + r.height + 40,
  );
  snapshot = await state();
  assert(Math.abs(snapshot.boxes[0].width - r.width - 40) < 0.01);
  assert.equal(
    snapshot.groups.find((g) => g.ids[0] === 5).x,
    moved.groups.find((g) => g.ids[0] === 5).x,
  );
  await page.evaluate(() => window.reloadBoxes());
  await page.waitForTimeout(100);
  assert.deepEqual(await state(), snapshot);
  // One loose piece leaves the box without dragging the container.
  await drag(370, 360, 760, 420);
  snapshot = await state();
  assert.equal(snapshot.groups.find((g) => g.ids[0] === 5).boxId, undefined);
  assert.equal(snapshot.groups.find((g) => g.ids[0] === 6).boxId, id);
  const handle = world(snapshot.boxes[0].x, snapshot.boxes[0].y);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.waitForTimeout(760);
  await page.mouse.up();
  assert.equal((await state()).boxes.length, 1);
  await page.mouse.click(handle.x + 38, handle.y);
  snapshot = await state();
  assert.equal(snapshot.boxes.length, 0);
  assert(snapshot.groups.every((g) => !g.boxId));
  assert.equal(snapshot.groups.flatMap((g) => g.ids).length, 16);
  // A tap creates an empty box, even over existing pieces.
  await page.evaluate(() => window.engine.toggleBoxMode());
  const at = world(650, 600);
  await page.mouse.click(at.x, at.y);
  snapshot = await state();
  assert.equal(snapshot.boxes.length, 1);
  assert(snapshot.groups.every((g) => !g.boxId));
  assert.deepEqual(errors, []);
  console.log(
    "Box selection, move, resize, restore, release, hidden deletion and empty box checks passed",
  );
} finally {
  await browser.close();
}
