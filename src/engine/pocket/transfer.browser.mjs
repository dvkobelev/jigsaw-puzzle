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
        ? { width: 1200, height: 800 }
        : { width: 390, height: 844 },
      hasTouch: !right,
      deviceScaleFactor: 2,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const ids = new WeakMap();
      let next = 0;
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.matches("[data-testid=drag-layer]"))
          this.canvas._pose = null;
        if (this.canvas.parentElement?.matches("[data-testid=pocket-track]"))
          this.canvas._slots = [];
        return clear.apply(this, args);
      };
      CanvasRenderingContext2D.prototype.drawImage = function (
        sprite,
        ...args
      ) {
        if (args.length === 4) {
          if (!ids.has(sprite)) ids.set(sprite, ++next);
          const pose = {
            id: ids.get(sprite),
            x: args[0],
            y: args[1],
            width: args[2],
            height: args[3],
          };
          if (this.canvas.matches("[data-testid=drag-layer]"))
            this.canvas._pose = pose;
          if (this.canvas.parentElement?.matches("[data-testid=pocket-track]"))
            (this.canvas._slots ??= []).push(pose);
        }
        return draw.call(this, sprite, ...args);
      };
    });
    await page.goto(url);
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
      )
      .filter({ hasText: "Доломиты" })
      .click();
    await page.getByRole("button", { name: "Начать игру" }).click();
    const tray = page.locator("[data-testid=pocket-track] canvas");
    const layer = page.locator("[data-testid=drag-layer]");
    const board = page.getByLabel("Игровое поле");
    await tray.waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector("[data-testid=pocket-track] canvas")._slots
          ?.length > 0,
    );
    const count = async () =>
      Number((await tray.getAttribute("aria-label")).match(/\d+/)[0]);
    const initial = await count();
    const b = await board.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.wheel(0, -180);
    await page.mouse.wheel(0, -180);
    await page.mouse.wheel(0, -180);
    await page.waitForTimeout(100);
    const box = await tray.boundingBox();
    const [first, neighbour] = await tray.evaluate((c) => c._slots);
    const start = {
      x: box.x + first.x + first.width * 0.54,
      y: box.y + first.y + first.height * 0.52,
    };
    const position = (distance) =>
      right
        ? { x: box.x - distance, y: start.y }
        : { x: start.x, y: box.y - distance };
    const cdp = right ? null : await page.context().newCDPSession(page);
    const down = async (point) => {
      if (cdp)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [point],
        });
      else {
        await page.mouse.move(point.x, point.y);
        await page.mouse.down();
      }
    };
    const up = async () => {
      if (cdp)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      else await page.mouse.up();
    };
    const move = async (point) => {
      if (cdp)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [point],
        });
      else await page.mouse.move(point.x, point.y, { steps: 3 });
      await page.waitForTimeout(45);
      return layer.evaluate((c) => c._pose);
    };
    const check = (actual, expected, message, tolerance = 1) =>
      assert.ok(
        Math.abs(actual - expected) < tolerance,
        message + ": " + actual + " vs " + expected,
      );
    await down(start);
    const startInside = await move(position(-12));
    assert.ok(
      startInside,
      "shared layer draws the held piece inside the pocket",
    );
    assert.equal(startInside.id, first.id);
    const earlySlots = await tray.evaluate((c) => c._slots);
    assert.ok(!earlySlots.some((slot) => slot.id === first.id));
    const shifted = earlySlots.find((slot) => slot.id === neighbour.id);
    assert.ok(
      shifted && (shifted.x !== neighbour.x || shifted.y !== neighbour.y),
      "pocket begins reflow before pointer-up",
    );
    check(
      startInside.width,
      first.width,
      "inside pocket keeps the thumbnail size",
    );
    const edgeInside = await move(position(-2));
    check(
      edgeInside.width,
      first.width,
      "size stays constant up to the boundary",
    );
    const middle = await move(position(32));
    const full = await move(position(90));
    assert.ok(
      Math.abs(full.width - first.width) > 5,
      "test requires visibly different board scale",
    );
    assert.ok(
      middle.width > Math.min(full.width, first.width) &&
        middle.width < Math.max(full.width, first.width),
      "scale interpolates across field side",
    );
    const overlayBox = await layer.boundingBox();
    check(
      (position(32).x - overlayBox.x - middle.x) / middle.width,
      0.54,
      "horizontal anchor",
      0.02,
    );
    check(
      (position(32).y - overlayBox.y - middle.y) / middle.height,
      0.52,
      "vertical anchor",
      0.02,
    );
    await up();
    await page.waitForTimeout(220);
    assert.equal(await count(), initial - 1);
    // Pick the exact board piece again and return it at a different slot.
    await down(position(90));
    const comingBack = await move(position(32));
    assert.ok(comingBack, "board piece picked");
    check(
      comingBack.width,
      middle.width,
      "reverse transition uses the same scale",
    );
    const returnedInside = await move(position(-8));
    check(
      returnedInside.width,
      first.width,
      "return inside pocket at thumbnail size",
    );
    const drop = right
      ? { x: box.x + box.width / 2, y: box.y + box.height * 0.7 }
      : { x: box.x + box.width * 0.7, y: box.y + box.height / 2 };
    const finalPose = await move(drop);
    check(finalPose.width, first.width, "moving along pocket does not resize");
    await up();
    await page.waitForTimeout(250);
    assert.equal(await count(), initial);
    const returned = await tray.evaluate(
      (c, id) => c._slots.find((s) => s.id === id),
      first.id,
    );
    assert.ok(returned, "returned piece lands in the visible area");
    assert.deepEqual(errors, []);
    console.log(
      `${right ? "Side" : "Bottom"}: constant pocket scale, reversible smooth transfer, anchor and return passed`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
