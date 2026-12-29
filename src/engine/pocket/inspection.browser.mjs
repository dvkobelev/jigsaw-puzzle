import { openCollection } from "../../ui/library/collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { touchPocketLift } from "./transfer.ts";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
try {
  for (const { viewport, touch = false } of [
    { viewport: { width: 820, height: 1000 } },
    { viewport: { width: 1200, height: 760 } },
    { viewport: { width: 390, height: 844 }, touch: true },
    { viewport: { width: 960, height: 540 }, touch: true },
  ]) {
    const page = await browser.newPage({
      viewport,
      deviceScaleFactor: 2,
      hasTouch: touch,
      isMobile: touch,
    });
    const cdp = touch ? await page.context().newCDPSession(page) : undefined;
    const touchEvent = (type, points) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const down = async (p) => {
      if (touch) await touchEvent("touchStart", [p]);
      else {
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
      }
    };
    const up = () => (touch ? touchEvent("touchEnd", []) : page.mouse.up());
    const dragMove = (p) =>
      touch ? touchEvent("touchMove", [p]) : page.mouse.move(p.x, p.y);

    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const ids = new WeakMap();
      let next = 0;
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      const stroke = CanvasRenderingContext2D.prototype.strokeRect;
      CanvasRenderingContext2D.prototype.strokeRect = function (...args) {
        if (isPocket(this.canvas))
          this.canvas._selected = (this.canvas._selected ?? 0) + 1;
        return stroke.apply(this, args);
      };
      const isPocket = (canvas) =>
        canvas.parentElement?.matches("[data-testid=pocket-track]");
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (isPocket(this.canvas)) {
          this.canvas._slots = [];
          this.canvas._selected = 0;
        }
        return clear.apply(this, args);
      };
      CanvasRenderingContext2D.prototype.drawImage = function (src, ...args) {
        if (isPocket(this.canvas) && args.length === 4) {
          if (!ids.has(src)) ids.set(src, ++next);
          (this.canvas._slots ??= []).push({
            id: ids.get(src),
            x: args[0],
            y: args[1],
            width: args[2],
            height: args[3],
          });
        }
        if (
          this.canvas.matches("[data-testid=drag-layer]") &&
          args.length === 8
        )
          this.canvas._sourceDraws = (this.canvas._sourceDraws ?? 0) + 1;
        return draw.call(this, src, ...args);
      };
    });
    await page.goto(url);
    await openCollection(page, "nature");
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
      )
      .filter({ hasText: "Доломиты" })
      .click();
    await page.getByRole("button", { name: "Начать игру" }).click();
    const tray = page.locator("[data-testid=pocket-track] canvas");
    const layer = page.locator("[data-testid=drag-layer]");
    await tray.waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector("[data-testid=pocket-track] canvas")._slots
          ?.length > 2,
    );
    const right = (await tray.getAttribute("data-position")) === "right";
    assert.equal(right, viewport.width > viewport.height);
    const box = await tray.boundingBox();
    const slots = () => tray.evaluate((c) => c._slots);
    const initial = await slots();
    const full = initial.filter((slot) => {
      const x = slot.x + slot.width / 2,
        y = slot.y + slot.height / 2;
      return x > 15 && x < box.width - 15 && y > 15 && y < box.height - 15;
    });
    const count = await tray.getAttribute("aria-label");
    const point = (slot) => ({
      x: box.x + slot.x + slot.width / 2,
      y: box.y + slot.y + slot.height / 2,
    });
    const others = (slot, list) => list.filter((s) => s.id !== slot.id);
    for (const slot of [full[0], full.at(-1)]) {
      const p = point(slot);
      await down(p);
      await dragMove({ x: p.x + 2, y: p.y - 2 });
      await page.waitForTimeout(430);
      assert.equal(
        await layer.evaluate((c) => c.width),
        0,
        "hold delay is longer than 350ms",
      );
      await page.waitForFunction(
        () => document.querySelector("[data-testid=drag-layer]").width > 0,
      );
      const early = await layer.boundingBox();
      await page.waitForTimeout(260);
      const large = await layer.boundingBox();
      assert.ok(large.width > slot.width * 2.5);
      assert.ok(early.width < large.width, "piece grows smoothly");
      const parent = await layer.evaluate((c) => {
        const { left, top, right, bottom } =
          c.parentElement.getBoundingClientRect();
        return { left, top, right, bottom };
      });
      assert.ok(large.x >= parent.left && large.y >= parent.top);
      assert.ok(large.x + large.width <= parent.right + 0.1);
      assert.ok(large.y + large.height <= parent.bottom + 0.1);
      assert.deepEqual(
        await slots(),
        others(slot, initial),
        "other slots stay fixed",
      );
      assert.equal(await tray.getAttribute("aria-label"), count);
      assert.equal(
        await tray.evaluate((c) => c._selected),
        0,
        "inspection does not select pieces",
      );
      const raster = await layer.evaluate((c) => ({
        width: c.width,
        height: c.height,
        draws: c._sourceDraws,
      }));
      assert.ok(
        raster.width >= large.width * 1.99,
        "preview uses physical resolution",
      );
      assert.ok(raster.draws > 0, "preview drawn directly from source");
      await up();
      await page.waitForTimeout(75);
      const returning = await layer.boundingBox();
      assert.ok(returning.width > slot.width && returning.width < large.width);
      assert.equal(
        await layer.evaluate((c) => c._sourceDraws),
        raster.draws,
        "animation reuses a single raster",
      );
      await page.waitForFunction(
        () => document.querySelector("[data-testid=drag-layer]").width === 0,
      );
      assert.deepEqual(
        await slots(),
        initial,
        "preview returns to original slot",
      );
    }
    const first = full[0];
    const p = point(first);
    const move = (d) =>
      dragMove({ x: p.x - (right ? d : 0), y: p.y - (right ? 0 : d) });
    await down(p);
    await move(10);
    await page.waitForTimeout(100);
    assert.deepEqual(
      await slots(),
      others(first, initial),
      "small drag reserves cell",
    );
    await up();
    await page.waitForTimeout(250);
    assert.deepEqual(await slots(), initial, "small drop keeps order");
    const inspect = async () => {
      await down(p);
      await page.waitForFunction(
        () => document.querySelector("[data-testid=drag-layer]").width > 0,
      );
      await page.waitForTimeout(260);
      return layer.boundingBox();
    };
    const gameBoard = await page.getByLabel("Игровое поле").boundingBox();
    // Test a board scale different from the thumbnail scale, including a
    // board on which pieces are larger than the enlarged inspection view.
    if (right) {
      await page.mouse.move(
        gameBoard.x + gameBoard.width / 2,
        gameBoard.y + gameBoard.height / 2,
      );
      for (let i = 0; i < 10; i++) await page.mouse.wheel(0, -180);
      await page.waitForTimeout(180);
    }
    const large = await inspect();
    const sourceDraws = await layer.evaluate((c) => c._sourceDraws);
    await move(14);
    await page.waitForTimeout(70);
    const mid = await layer.boundingBox();
    await page.waitForTimeout(200);
    const overPocketLong = await layer.boundingBox();
    assert.ok(
      mid.width < large.width &&
        mid.width > first.width &&
        Math.abs(overPocketLong.width - first.width) < 1,
      "inspection smoothly returns to thumbnail size above pocket",
    );
    assert.deepEqual(
      await slots(),
      others(first, initial),
      "inspection drag reserves cell until larger movement",
    );
    assert.ok(
      (await layer.evaluate((c) => c._sourceDraws)) <= sourceDraws + 1,
      "handoff reuses high-resolution preview, rebuilding at most once",
    );
    // Early release returns to the original slot, even after handoff.
    await up();
    await page.waitForTimeout(70);
    assert.ok(await layer.evaluate((c) => c.width > 0));
    await page.waitForFunction(
      () => document.querySelector("[data-testid=drag-layer]").width === 0,
    );
    assert.deepEqual(
      await slots(),
      initial,
      "short inspected drag keeps order",
    );
    if (touch) {
      // A second finger cancels the active inspection and hands the pocket
      // back to the existing pinch gesture. No piece is moved or selected.
      await inspect();
      const second = right
        ? { x: p.x, y: p.y + 100 }
        : { x: p.x + 100, y: p.y };
      await touchEvent("touchStart", [
        { ...p, id: 0 },
        { ...second, id: 1 },
      ]);
      await page.waitForFunction(
        () => document.querySelector("[data-testid=drag-layer]").width === 0,
      );
      await up();
      assert.equal(await tray.evaluate((c) => c._selected), 0);
      assert.deepEqual(
        await slots(),
        initial,
        "pinch cancels active inspection",
      );
      await touchEvent("touchStart", [p]);
      await touchEvent("touchCancel", []);
      await page.waitForTimeout(750);
      assert.equal(
        await layer.evaluate((c) => c.width),
        0,
        "cancelled hold stays cancelled",
      );
    }
    await inspect();
    await move(14);
    await page.waitForTimeout(260);
    const overPocket = await layer.boundingBox();
    const edge = right ? box.x : box.y;
    const crossing = (d) =>
      dragMove(right ? { x: edge - d, y: p.y } : { x: p.x, y: edge - d });
    await crossing(-1);
    await page.waitForTimeout(70);
    assert.ok(
      Math.abs((await layer.boundingBox()).width - overPocket.width) < 1,
      "thumbnail size stays unchanged up to pocket boundary",
    );
    await crossing(32);
    await page.waitForTimeout(70);
    const middle = await layer.boundingBox();
    await crossing(90);
    await page.waitForTimeout(70);
    const overField = await layer.boundingBox();
    assert.ok(
      Math.abs(overField.width - overPocket.width) > 5,
      "test needs distinct board and pocket sizes",
    );
    assert.ok(
      middle.width > Math.min(overField.width, overPocket.width) &&
        middle.width < Math.max(overField.width, overPocket.width),
      "interpolation from thumbnail to board scale on field side",
    );
    await crossing(-1);
    await page.waitForTimeout(70);
    assert.ok(
      Math.abs((await layer.boundingBox()).width - overPocket.width) < 1,
      "returning above pocket restores thumbnail size",
    );
    const target = {
      x: gameBoard.x + gameBoard.width / 2,
      y: gameBoard.y + gameBoard.height / 2,
    };
    await dragMove(target);
    await page.waitForTimeout(80);
    assert.ok(
      Math.abs((await layer.boundingBox()).width - overField.width) < 1,
    );
    assert.notDeepEqual(
      await slots(),
      others(first, initial),
      "large drag starts reflow",
    );
    assert.equal(
      await tray.getAttribute("aria-label"),
      count,
      "membership remains committed only on release",
    );
    await up();
    await page.waitForTimeout(250);
    assert.equal(
      Number((await tray.getAttribute("aria-label")).match(/\d+/)[0]),
      Number(count.match(/\d+/)[0]) - 1,
    );
    assert.equal(await layer.evaluate((c) => c.width), 0);
    // Pick it up on the board: its ordinary board sprite has the same size.
    const placed = { ...target, y: target.y - (touch ? touchPocketLift : 0) };
    await down(placed);
    await dragMove({ x: placed.x + 3, y: placed.y + 3 });
    await page.waitForTimeout(80);
    const ordinary = await layer.boundingBox();
    assert.ok(
      Math.abs(ordinary.width - overField.width) < 4,
      "inspected drag reaches actual board scale",
    );
    await up();
    assert.deepEqual(errors, []);
    console.log(
      `${touch ? "Touch" : "Mouse"} ${right ? "Right" : "Bottom"}: smooth inspection, viewport clamp, high resolution, reserved slots, thumbnail handoff and delayed reflow passed`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
