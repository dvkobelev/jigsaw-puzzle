import { openCollection } from "../../ui/library/collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
try {
  for (const right of [false, true]) {
    const page = await browser.newPage({
      viewport: right
        ? { width: 1440, height: 900 }
        : { width: 390, height: 844 },
      hasTouch: !right,
      deviceScaleFactor: 2,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem("pocketSizeAdjustment", "100");
      localStorage.setItem("pocketColumns", "4");
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      const stroke = CanvasRenderingContext2D.prototype.strokeRect;
      const ids = new WeakMap();
      let next = 0;
      const isPocket = (c) =>
        c.parentElement?.matches("[data-testid=pocket-track]");
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (isPocket(this.canvas)) {
          this.canvas._slots = [];
          this.canvas._selected = 0;
        }
        return clear.apply(this, args);
      };
      CanvasRenderingContext2D.prototype.drawImage = function (
        sprite,
        ...args
      ) {
        if (isPocket(this.canvas) && args.length === 4) {
          if (!ids.has(sprite)) ids.set(sprite, ++next);
          (this.canvas._slots ??= []).push({
            id: ids.get(sprite),
            x: args[0],
            y: args[1],
            width: args[2],
            height: args[3],
          });
        }
        return draw.call(this, sprite, ...args);
      };
      CanvasRenderingContext2D.prototype.strokeRect = function (...args) {
        if (isPocket(this.canvas)) this.canvas._selected++;
        return stroke.apply(this, args);
      };
    });
    const tray = page.locator("[data-testid=pocket-track] canvas");
    const layer = page.locator("[data-testid=drag-layer]");
    const card = (name) =>
      page
        .locator(
          "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
        )
        .filter({ hasText: name });
    const ready = async () => {
      await tray.waitFor();
      await page.waitForFunction(
        () =>
          document.querySelector("[data-testid=pocket-track] canvas")?._slots
            ?.length > 0,
      );
    };
    const start = async (name) => {
      await openCollection(page, "nature");
      await card(name).click();
      const radio = page
        .getByRole("radiogroup", { name: "Количество деталей" })
        .getByRole("radio", { checked: true });
      // Keep at least a few dozen pieces, including after scrolling.
      await radio.press("End");
      await page.getByRole("button", { name: "Начать игру" }).click();
      await ready();
    };
    const saved = () =>
      page.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const r = indexedDB.open("keyval-store", 1);
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
        try {
          return await new Promise((resolve, reject) => {
            const r = db
              .transaction("keyval")
              .objectStore("keyval")
              .getAll(IDBKeyRange.bound("party-meta:", "party-meta:\uffff"));
            r.onsuccess = () =>
              resolve(r.result.sort((a, b) => b.updatedAt - a.updatedAt)[0]);
            r.onerror = () => reject(r.error);
          });
        } finally {
          db.close();
        }
      });
    const slots = () => tray.evaluate((c) => c._slots);
    const count = () => tray.getAttribute("aria-label");
    const selected = () => tray.evaluate((c) => c._selected);
    await page.goto(url);
    await start("Доломиты");
    const initialCount = await count();
    const initialBox = await tray.boundingBox();
    const initialWidth = (await slots())[0].width;
    await tray.press("PageDown");
    await page.waitForTimeout(500);
    const before = await saved();
    assert.equal(before.pocketZoom, 1);
    assert.ok(before.pocketAnchor !== undefined);
    const initialSlots = await slots();
    const first = initialSlots.find((s) =>
      right ? s.y + s.height / 2 > 0 : s.x + s.width / 2 > 0,
    );
    assert.ok(first);
    // Ctrl+wheel zooms rather than scrolling, both in the bottom and side pocket.
    await page.mouse.move(
      initialBox.x + initialBox.width / 2,
      initialBox.y + initialBox.height / 2,
    );
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -180);
    await page.keyboard.up("Control");
    await page.waitForTimeout(500);
    const afterWheel = await saved();
    assert.ok(afterWheel.pocketZoom > 1);
    assert.ok((await slots())[0].width > initialWidth * 1.05);
    assert.ok(
      (await slots()).some((s) => s.id === first.id),
      "first visible piece stays visible",
    );
    if (right) assert.equal((await tray.boundingBox()).width, initialBox.width);
    else assert.ok((await tray.boundingBox()).height > initialBox.height);
    if (!right) {
      // A real two-finger gesture must survive the board resize, without
      // turning into drag/selection when one finger is removed.
      const box = await tray.boundingBox();
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, points) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      const y = box.y + box.height * 0.55;
      const a = { x: 105, y, id: 1 },
        b = { x: 225, y, id: 2 };
      await touch("touchStart", [a]);
      await touch("touchStart", [a, b]);
      await touch("touchMove", [
        { ...a, x: 65 },
        { ...b, x: 265 },
      ]);
      await page.waitForTimeout(140);
      await touch("touchMove", [
        { ...a, x: 40 },
        { ...b, x: 300 },
      ]);
      await page.waitForTimeout(140);
      await touch("touchEnd", []);
      await page.waitForTimeout(500);
      const afterPinch = await saved();
      assert.ok(
        afterPinch.pocketZoom > afterWheel.pocketZoom * 1.5,
        "pinch continues after resize",
      );
      assert.ok(
        Math.abs(
          afterPinch.pocketZoom -
            Math.min(2.5, (afterWheel.pocketZoom * 260) / 120),
        ) < 0.06,
      );
      assert.equal(afterPinch.pocketAnchor, before.pocketAnchor);
    }
    const final = await saved();
    const finalBox = await tray.boundingBox();
    const finalWidth = (await slots())[0].width;
    assert.equal(await count(), initialCount);
    assert.equal(await selected(), 0);
    assert.equal(await layer.evaluate((c) => c.width * c.height), 0);
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("pocketSizeAdjustment")),
      "100",
    );

    // Persist on exit/reload, then verify a separate party starts neutral.
    await page.getByRole("button", { name: "Меню игры" }).click();
    await page.getByRole("menuitem", { name: "Мои партии" }).click();
    await page.reload();
    await page.getByRole("button", { name: "Мои партии", exact: true }).click();
    await card("Доломиты").click();
    await ready();
    assert.ok(Math.abs((await slots())[0].width - finalWidth) < 0.1);
    assert.ok(
      Math.abs((await tray.boundingBox()).height - finalBox.height) < 0.1,
    );
    assert.equal((await saved()).pocketZoom, final.pocketZoom);
    assert.equal(await count(), initialCount);
    await page.getByRole("button", { name: "Меню игры" }).click();
    await page.getByRole("menuitem", { name: "Галерея" }).click();
    await start("Японский сад");
    assert.equal((await saved()).pocketZoom, 1);
    assert.ok(
      Math.abs((await slots())[0].width - initialWidth) < initialWidth * 0.1,
    );
    assert.deepEqual(errors, []);
    console.log(
      `${right ? "Side" : "Bottom"}: party zoom, anchor, persistence, no false drag, independent base setting passed`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
