import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
try {
  for (const { right, tablet, viewport } of [
    { right: false, viewport: { width: 390, height: 844 } },
    { right: true, viewport: { width: 1200, height: 800 } },
    { right: false, tablet: true, viewport: { width: 800, height: 1100 } },
  ]) {
    const page = await browser.newPage({
      viewport,
      hasTouch: !right,
      deviceScaleFactor: 2,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (tablet)
      await page.addInitScript(() => {
        localStorage.setItem("renderQuality", "100");
        localStorage.setItem("edgeGuard", "24");
      });
    await page.addInitScript(() => {
      const ids = new WeakMap();
      let next = 0;
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      const stroke = CanvasRenderingContext2D.prototype.strokeRect;
      const isPocket = (canvas) =>
        canvas.parentElement?.matches("[data-testid=pocket-track]");
      const isBoard = (canvas) =>
        canvas.nextElementSibling?.getAttribute("aria-label") ===
        "Игровое поле";
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.matches("[data-testid=drag-layer]")) {
          this.canvas._poses = [];
          this.canvas._clears = (this.canvas._clears ?? 0) + 1;
        }
        if (isPocket(this.canvas)) {
          this.canvas._slots = [];
          this.canvas._selectedCount = 0;
        }
        if (isBoard(this.canvas)) this.canvas._pieces = [];
        return clear.apply(this, args);
      };
      CanvasRenderingContext2D.prototype.strokeRect = function (...args) {
        if (isPocket(this.canvas)) this.canvas._selectedCount++;
        return stroke.apply(this, args);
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
          if (this.canvas.matches("[data-testid=drag-layer]")) {
            (this.canvas._poses ??= []).push(pose);
            this.canvas._draws = (this.canvas._draws ?? 0) + 1;
          }
          if (isPocket(this.canvas)) (this.canvas._slots ??= []).push(pose);
          if (isBoard(this.canvas)) (this.canvas._pieces ??= []).push(pose);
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
    const radio = page
      .getByRole("radiogroup", { name: "Количество деталей" })
      .getByRole("radio", { checked: true });
    if (right) await radio.press("End");
    if (tablet) {
      await radio.press("Home");
      for (let i = 0; i < 3; i++) await radio.press("ArrowRight");
    }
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
    // Apply after the engine has started, including a tablet with a render
    // ratio lower than the physical device ratio.
    if (right || tablet) {
      await page.getByRole("button", { name: "Меню игры" }).click();
      await page.getByRole("menuitem", { name: "Настройки" }).click();
      const dialog = page.getByRole("dialog", { name: "Настройки" });
      await dialog.getByText("Расширенные настройки", { exact: true }).click();
      const align = dialog.getByRole("checkbox", {
        name: "Выравнивание при перетаскивании",
      });
      assert.equal(await align.isChecked(), false);
      await align.check();
      assert.equal(
        await page.evaluate(() => localStorage.getItem("pixelAlignDrag")),
        "true",
      );
      await dialog.getByRole("button", { name: "Закрыть" }).click();
    }
    const count = async () =>
      Number((await tray.getAttribute("aria-label")).match(/\d+/)[0]);
    const initial = await count();
    if (tablet) assert.equal(initial, 24);
    const b = await board.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (let i = 0; i < (right ? 11 : 3); i++) await page.mouse.wheel(0, -180);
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
      const result = await layer.evaluate((c) => {
        const pose = c._poses?.at(-1);
        if (!pose || !c.width) return undefined;
        const rect = c.getBoundingClientRect();
        return {
          ...pose,
          layerX: rect.left,
          layerY: rect.top,
          x: pose.x + rect.left,
          y: pose.y + rect.top,
          pixels: c.width * c.height,
          ratio: c.width / rect.width,
          draws: c._draws,
          clears: c._clears,
        };
      });
      if (result && (right || tablet)) {
        for (const pos of [result.layerX, result.layerY])
          assert.ok(
            Math.abs(pos * 2 - Math.round(pos * 2)) < 0.01,
            "drag layer is aligned to physical pixels",
          );
      }
      return result;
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
    check(
      startInside.ratio,
      tablet ? 1 : 2,
      "drag bitmap uses selected display ratio",
      0.01,
    );
    const earlySlots = await tray.evaluate((c) => c._slots);
    assert.ok(!earlySlots.some((slot) => slot.id === first.id));
    check(
      startInside.width,
      first.width,
      "inside pocket keeps the thumbnail size",
    );
    assert.ok(
      startInside.pixels < b.width * b.height,
      "only the held piece has a raster surface",
    );
    const edgeInside = await move(position(-2));
    assert.equal(
      edgeInside.draws,
      startInside.draws,
      "constant scale reuses the bitmap",
    );
    assert.equal(
      edgeInside.clears,
      startInside.clears,
      "translation never clears the bitmap",
    );
    assert.ok(
      Math.hypot(edgeInside.x - startInside.x, edgeInside.y - startInside.y) >
        5,
    );
    check(
      edgeInside.width,
      first.width,
      "size stays constant up to the boundary",
    );
    const middle = await move(position(32));
    const shifted = (await tray.evaluate((c) => c._slots)).find(
      (slot) => slot.id === neighbour.id,
    );
    assert.ok(
      shifted && (shifted.x !== neighbour.x || shifted.y !== neighbour.y),
      "pocket begins reflow after moving about one radius, before pointer-up",
    );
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
    check(
      (position(32).x - middle.x) / middle.width,
      0.54,
      "horizontal anchor",
      0.02,
    );
    check(
      (position(32).y - middle.y) / middle.height,
      0.52,
      "vertical anchor",
      0.02,
    );
    const translated = await move(position(100));
    assert.equal(
      translated.draws,
      full.draws,
      "board movement reuses the bitmap",
    );
    await move(position(90));
    await up();
    await page.waitForTimeout(220);
    assert.equal(await count(), initial - 1);
    assert.equal(
      await layer.evaluate((c) => c.width * c.height),
      0,
      "idle layer releases its bitmap",
    );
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
    const slots = () => tray.evaluate((c) => c._slots);
    const pointFor = (slot) => ({
      x: box.x + slot.x + slot.width / 2,
      y: box.y + slot.y + slot.height / 2,
    });
    const click = ({ x, y }) => page.mouse.click(x, y);
    if (right) {
      assert.ok(
        initial > 24,
        "test needs a pocket larger than the selection cap",
      );
      const visited = new Set();
      while (visited.size < 25) {
        const current = (await slots()).filter(
          ({ id, y, height }) =>
            !visited.has(id) &&
            y + height / 2 > 0 &&
            y + height / 2 < box.height,
        );
        await page.keyboard.down("Control");
        for (const slot of current) {
          await click(pointFor(slot));
          visited.add(slot.id);
          if (visited.size === 25) break;
        }
        await page.keyboard.up("Control");
        if (visited.size === 25) break;
        const last = (await slots()).at(-1).id;
        await tray.press("PageDown");
        await page.waitForFunction(
          (last) =>
            document
              .querySelector("[data-testid=pocket-track] canvas")
              ._slots.at(-1).id !== last,
          last,
        );
      }
      await page.getByRole("alert").filter({ hasText: "24 деталей" }).waitFor();
      assert.equal(await count(), initial, "selection does not move pieces");
      await tray.press("Escape");
    }
    {
      const picked = (await slots())
        .filter((slot) => {
          const point = pointFor(slot);
          return right
            ? point.y > box.y + 40 && point.y < box.y + box.height - 40
            : point.x > box.x && point.x < box.x + box.width;
        })
        .slice(0, 3);
      assert.equal(picked.length, 3);
      const anchor = pointFor(picked[0]);
      if (right) {
        await page.keyboard.down("Control");
        for (const slot of picked) await click(pointFor(slot));
        await click(pointFor(picked[2]));
        await page.keyboard.up("Control");
      } else {
        const tap = async (point) => {
          await down(point);
          await up();
        };
        const selected = () => tray.evaluate((c) => c._selectedCount);
        await tap(anchor);
        assert.equal(
          await selected(),
          0,
          "ordinary taps do not start selection",
        );
        await down(anchor);
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchCancel",
          touchPoints: [],
        });
        await page.waitForTimeout(550);
        assert.equal(await selected(), 0, "cancelled hold does not select");
        await down(anchor);
        await page.waitForFunction(
          () =>
            document.querySelector("[data-testid=pocket-track] canvas")
              ._selectedCount === 1,
        );
        await up();
        await tap(pointFor(picked[1]));
        await tap(pointFor(picked[2]));
        await tap(pointFor(picked[2]));
        await page.waitForFunction(
          () =>
            document.querySelector("[data-testid=pocket-track] canvas")
              ._selectedCount === 2,
        );
      }
      const destination = right
        ? { x: box.x - 90, y: anchor.y }
        : { x: anchor.x, y: box.y - 90 };
      const expectBatch = async () => {
        const poses = await layer.evaluate((c) => c._poses);
        assert.deepEqual(
          poses.map(({ id }) => id),
          [picked[1].id, picked[0].id],
        );
        assert.ok(poses[0].x > poses[1].x && poses[0].y > poses[1].y);
      };
      await down(anchor);
      await move(destination);
      await expectBatch();
      await move(anchor);
      await up();
      await page.waitForTimeout(220);
      assert.equal(await count(), initial, "cancel restores all pocket pieces");
      assert.deepEqual(
        (await slots())
          .filter(({ id }) => picked.some((slot) => slot.id === id))
          .map(({ id }) => id),
        picked.map(({ id }) => id),
        "cancel preserves pocket order",
      );
      await down(anchor);
      await move(destination);
      await expectBatch();
      await up();
      assert.equal(await count(), initial - 2);
      await page.waitForFunction(() => {
        const field = document.querySelector(
          'canvas[aria-label="Игровое поле"]',
        );
        return field.previousElementSibling._pieces?.length === 2;
      });
      const placed = await board.evaluate(
        (c) => c.previousElementSibling._pieces,
      );
      assert.deepEqual(
        placed.map(({ id }) => id),
        [picked[1].id, picked[0].id],
      );
      assert.ok(placed[0].x > placed[1].x && placed[0].y > placed[1].y);
      assert.equal(
        await page.getByTestId("progress-track").getAttribute("aria-valuenow"),
        "0",
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      `${tablet ? "24-piece tablet" : right ? "Side" : "Bottom"}: small raster, bitmap reuse, reversible transfer, anchor and return passed`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
