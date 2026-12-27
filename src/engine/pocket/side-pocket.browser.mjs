import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { effectivePocketScale } from "./pocket.ts";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const tray = page.locator("[data-testid=pocket-track] canvas");
const board = page.getByLabel("Игровое поле");
const base = page.locator(
  'main > canvas[aria-hidden="true"]:not([data-testid=drag-layer])',
);
const count = async () =>
  Number((await tray.getAttribute("aria-label")).match(/\d+/)[0]);
const snapshot = () => tray.evaluate((c) => c.toDataURL());
const camera = () =>
  base.evaluate((c) => ({
    scale: c._camera[0],
    x: (c.width / 2 - c._camera[4]) / c._camera[0],
    y: (c.height / 2 - c._camera[5]) / c._camera[0],
  }));
const wait = () => page.waitForTimeout(200);
const drag = async (x, y, dx, dy) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
  await wait();
};
const settings = async (mode) => {
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Настройки" }).click();
  const dialog = page.getByRole("dialog", { name: "Настройки" });
  await dialog.getByLabel("Расположение кармана").selectOption(mode);
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await wait();
};
try {
  await page.addInitScript(() => {
    localStorage.setItem("mouseTolerance", "0");
    const original = CanvasRenderingContext2D.prototype.setTransform;
    CanvasRenderingContext2D.prototype.setTransform = function (...args) {
      if (
        this.canvas.getAttribute("aria-hidden") === "true" &&
        args.length === 6
      )
        this.canvas._camera = args;
      return original.apply(this, args);
    };
  });
  await page.goto(url + "icon.svg");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("keyval-store", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("keyval");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction("keyval", "readwrite"),
      store = tx.objectStore("keyval");
    store.put(true, "gallery-migrated");
    store.put(
      {
        id: "side-test",
        imageId: "builtin:dolomites",
        cols: 10,
        rows: 10,
        seed: 123,
        geometry: 4,
        progress: 1,
        elapsedMs: 0,
        updatedAt: Date.now(),
      },
      "party-meta:side-test",
    );
    store.put(
      {
        edgesOnly: false,
        groups: Array.from({ length: 100 }, (_, id) => ({
          ids: [id],
          x: 0,
          y: 0,
          locked: false,
          ...(id === 11 ? {} : { inPocket: true }),
        })),
      },
      "party-data:side-test",
    );
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
  await page.goto(url);
  await page.getByRole("button", { name: "Мои партии", exact: true }).click();
  await page
    .locator(
      "[data-testid=library-panel][data-active=true][aria-label=Партии] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .click();
  await tray.waitFor();
  await wait();
  assert.equal(await tray.getAttribute("data-position"), "right");
  const separator = page.getByRole("separator", { name: "Ширина кармана" });
  const pitch = Number(await separator.getAttribute("aria-valuemin"));
  const initialWidth = (await tray.boundingBox()).width;
  assert.equal(initialWidth, Math.floor(200 / pitch) * pitch);
  assert.equal(initialWidth % pitch, 0);
  assert.equal(await count(), 99);
  const img = await base.evaluate((c) => c.toDataURL());
  await page.getByRole("button", { name: "Края", exact: true }).click();
  await wait();
  assert.equal(await count(), 36);
  assert.equal(
    await base.evaluate((c) => c.toDataURL()),
    img,
    "interior board piece must stay.",
  );
  const b = await board.boundingBox();
  const startCamera = await base.evaluate((c) => c._camera);
  await drag(
    b.x + startCamera[4] + 144.8 * 1.5 * startCamera[0],
    b.y + startCamera[5] + 108.6 * 1.5 * startCamera[0],
    35,
    0,
  );
  assert.notEqual(
    await base.evaluate((c) => c.toDataURL()),
    img,
    "interior board piece remains draggable",
  );
  await page.getByRole("button", { name: "Края", exact: true }).click();
  await wait();
  // Resize without losing the world coordinate at the center or zoom.
  const before = await camera();
  const handle = await page
    .getByRole("separator", { name: "Ширина кармана" })
    .boundingBox();
  await drag(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
    -140,
    0,
  );
  const resizedWidth = Math.round((initialWidth + 140) / pitch) * pitch;
  assert.equal((await tray.boundingBox()).width, resizedWidth);
  const after = await camera();
  assert.ok(
    Math.abs(before.scale - after.scale) < 1e-8 &&
      Math.abs(before.x - after.x) < 1 &&
      Math.abs(before.y - after.y) < 1,
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("pocketColumns")),
    String(resizedWidth / pitch),
  );
  // Scroll along the side and pull a piece from the visible row.
  const box = await tray.boundingBox();
  const snap = await snapshot();
  await drag(box.x + box.width / 2, box.y + 200, 0, -140);
  assert.notEqual(await snapshot(), snap);
  assert.equal(await count(), 99);
  await tray.press("Home");
  await wait();
  // Sample a solid pixel near the center of the first row's first visible piece.
  const at = await tray.evaluate((c) => {
    const y = 35;
    const row = c.getContext("2d").getImageData(0, y, c.width, 1).data;
    let x = 10;
    while (x < c.width && row[x * 4 + 3] < 240) x++;
    const start = x;
    while (x < c.width && row[x * 4 + 3] >= 240) x++;
    if (start === c.width) throw new Error("No visible piece");
    return { x: (start + x - 1) / 2, y };
  });
  await drag(box.x + at.x, box.y + at.y, -at.x - 100, 0);
  assert.equal(await count(), 98);
  await page.screenshot({ path: ".side-pocket-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await wait();
  assert.equal(await tray.getAttribute("data-position"), "bottom");
  assert.ok(
    Math.abs(
      (await tray.boundingBox()).height - 90 * effectivePocketScale(100, 100),
    ) < 0.1,
  );
  await settings("right");
  assert.equal(await tray.getAttribute("data-position"), "right");
  assert.ok((await tray.boundingBox()).width <= 175);
  await settings("bottom");
  assert.equal(await tray.getAttribute("data-position"), "bottom");
  await page.setViewportSize({ width: 1440, height: 800 });
  await wait();
  assert.equal(await tray.getAttribute("data-position"), "bottom");
  await settings("auto");
  assert.equal(await tray.getAttribute("data-position"), "right");
  assert.equal((await tray.boundingBox()).width, resizedWidth);
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Настройки" }).click();
  await page.locator("#pocket-size").fill("125");
  await page
    .getByRole("dialog", { name: "Настройки" })
    .getByRole("button", { name: "Закрыть" })
    .click();
  await wait();
  const largerPitch = Number(await separator.getAttribute("aria-valuemin"));
  assert.ok(largerPitch > pitch);
  assert.equal((await tray.boundingBox()).width % largerPitch, 0);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("pocketSizeAdjustment")),
    "125",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await wait();
  assert.ok(
    Math.abs(
      (await tray.boundingBox()).height - 90 * effectivePocketScale(125, 100),
    ) < 0.1,
  );
  // Scroll to an exact cell and leave immediately, before the debounce.
  // The cleanup checkpoint persists the anchor even without a game move.
  await tray.press("Home");
  await wait();
  const atStart = await snapshot();
  for (let i = 0; i < 8; i++) await tray.press("ArrowRight");
  await page.waitForTimeout(80);
  const beforeReopen = await snapshot();
  assert.notEqual(beforeReopen, atStart);
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Мои партии" }).click();
  await page
    .locator(
      "[data-testid=library-panel][data-active=true][aria-label=Партии] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .click();
  await tray.waitFor();
  await wait();
  assert.equal(
    await snapshot(),
    beforeReopen,
    "position persists on leaving/reopening a party",
  );
  await page.reload();
  await page.getByRole("button", { name: "Мои партии", exact: true }).click();
  await page
    .locator(
      "[data-testid=library-panel][data-active=true][aria-label=Партии] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .click();
  await tray.waitFor();
  await wait();
  assert.equal(
    await snapshot(),
    beforeReopen,
    "position persists after browser reload",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Automatic/manual pocket layout, resize, camera, edge filtering and side gestures passed",
  );
} finally {
  await browser.close();
}
