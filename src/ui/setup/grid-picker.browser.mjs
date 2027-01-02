import { openCollection } from "../library/collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 1,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const rail = page.getByRole("radiogroup", { name: "Количество деталей" });
const options = rail.getByRole("radio");
const selected = () => rail.getByRole("radio", { checked: true });
const expectCrispGrid = async (cols, rows, previewPage = page) => {
  await previewPage.waitForFunction(
    ({ cols, rows }) => {
      const canvas = document.querySelector("[data-testid=preview-geometry]");
      if (!canvas) return false;
      const rect = canvas.getBoundingClientRect();
      const ratio = devicePixelRatio;
      const { width, height } = canvas;
      if (
        width !== Math.round(rect.width * ratio) ||
        height !== Math.round(rect.height * ratio)
      )
        return false;
      if (Math.abs(rect.width / rect.height - 4 / 3) > 0.02) return false;
      const rgb = getComputedStyle(canvas.parentElement)
        .backgroundColor.match(/\d+/g)
        .slice(0, 3)
        .map(Number);
      const ctx = canvas.getContext("2d");
      const thickness = Math.max(1, Math.round(ratio));
      const x = Math.round(width / cols - thickness / 2);
      const y = Math.round(height / rows - thickness / 2);
      const same = (pixel) =>
        rgb.every((value, i) => pixel[i] === value) && pixel[3] === 255;
      return (
        same(ctx.getImageData(x, 0, 1, 1).data) &&
        same(ctx.getImageData(0, y, 1, 1).data) &&
        ctx.getImageData(0, 0, 1, 1).data[3] === 0
      );
    },
    { cols, rows },
  );
};
const centered = async () => {
  await page.waitForFunction(() => {
    const rail = document.querySelector("[data-testid=grid-rail]");
    const option = rail?.querySelector('[aria-checked="true"]');
    if (!rail || !option) return false;
    const a = rail.getBoundingClientRect(),
      b = option.getBoundingClientRect();
    return Math.abs(a.x + a.width / 2 - b.x - b.width / 2) < 2;
  });
};
const index = () =>
  rail.evaluate((el) =>
    Array.from(el.querySelectorAll('[role="radio"]')).findIndex(
      (b) => b.getAttribute("aria-checked") === "true",
    ),
  );
const followsCenter = () =>
  page.waitForFunction(() => {
    const rail = document.querySelector("[data-testid=grid-rail]");
    if (!rail) return false;
    const rect = rail.getBoundingClientRect();
    const center = rect.x + rect.width / 2;
    const nearest = [...rail.querySelectorAll('[role="radio"]')].reduce(
      (best, option) => {
        const distance = (el) => {
          const box = el.getBoundingClientRect();
          return Math.abs(box.x + box.width / 2 - center);
        };
        return distance(option) < distance(best) ? option : best;
      },
    );
    return nearest.getAttribute("aria-checked") === "true";
  });
const pinch = async (cdp, box) => {
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const points = (distance) => [
    { x: x - distance, y, id: 1 },
    { x: x + distance, y, id: 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: points(20),
  });
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: points(20 + i * 7),
    });
    await page.waitForTimeout(20);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
};
try {
  await page.addInitScript(() => {
    const setTransform = CanvasRenderingContext2D.prototype.setTransform;
    CanvasRenderingContext2D.prototype.setTransform = function (...args) {
      if (
        this.canvas.matches(
          "main > canvas[aria-hidden]:not([data-testid=drag-layer])",
        )
      )
        this.canvas._cameraZoom = args[0];
      return setTransform.apply(this, args);
    };
  });
  await page.goto(url);
  await openCollection(page, "nature");
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .tap();
  await rail.waitFor();
  await centered();
  const childOptions = [24, 35, 48].map((count) =>
    rail.getByRole("radio", { name: new RegExp(`^${count} деталей,`) }),
  );
  for (const [i, option] of childOptions.entries())
    assert.equal(
      await option.getAttribute("data-difficulty"),
      String([24, 35, 48][i]),
    );
  const childColors = await Promise.all(
    childOptions.map((option) =>
      option.evaluate((el) =>
        getComputedStyle(el).getPropertyValue("--difficulty-color").trim(),
      ),
    ),
  );
  assert.equal(
    new Set(childColors).size,
    3,
    "child presets have distinct colors",
  );
  assert.match(await childOptions[1].getAttribute("aria-label"), /7 × 5/);
  const bubble = (option) => option.getByTestId("grid-bubble");
  const bubbleSize = async (option) =>
    (await bubble(option).boundingBox()).width;
  const bubbleColor = (option) =>
    bubble(option).evaluate((el) => getComputedStyle(el).backgroundColor);
  const bubbleAlpha = (option) =>
    bubble(option).evaluate((el) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data[3];
    });
  const slotSize = await childOptions[1].evaluate((el) => el.offsetWidth);
  const inactiveSize = await bubbleSize(childOptions[1]);
  const inactiveColor = await bubbleColor(childOptions[1]);
  const bubbleWidth = await bubble(childOptions[1]).evaluate(
    (el) => el.offsetWidth,
  );
  assert.ok(Math.abs(inactiveSize / bubbleWidth - 0.66) < 0.01);
  assert.equal(await bubbleAlpha(childOptions[1]), 153);
  assert.equal(await bubbleAlpha(childOptions[0]), 255);
  assert.notEqual(
    await bubble(childOptions[1]).evaluate(
      (el) => getComputedStyle(el).transitionDuration,
    ),
    "0s",
  );
  await childOptions[1].tap();
  await centered();
  assert.equal(await selected().getAttribute("data-difficulty"), "35");
  await page.waitForFunction(() => {
    const bubble = document.querySelector(
      '[aria-checked="true"] [data-testid="grid-bubble"]',
    );
    return (
      bubble &&
      bubble
        .getAnimations()
        .every((animation) => animation.playState === "finished") &&
      Math.abs(bubble.getBoundingClientRect().width - bubble.offsetWidth) < 1
    );
  });
  assert.ok((await bubbleSize(childOptions[1])) > inactiveSize * 1.3);
  assert.notEqual(await bubbleColor(childOptions[1]), inactiveColor);
  assert.equal(await bubbleAlpha(childOptions[1]), 255);
  assert.equal(
    await childOptions[1].evaluate((el) => el.offsetWidth),
    slotSize,
  );
  assert.ok(
    Math.abs(
      (await bubble(childOptions[1]).boundingBox()).height -
        (await bubbleSize(childOptions[1])),
    ) < 1,
  );
  await expectCrispGrid(7, 5);
  await page.screenshot({ path: ".picker-colors-mobile.png" });
  await page.getByRole("button", { name: "Меньше деталей" }).tap();
  await centered();
  assert.equal(await selected().getAttribute("data-difficulty"), "24");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await bubble(childOptions[1]).evaluate(
      (el) => getComputedStyle(el).transitionDuration,
    ),
    "0s",
  );
  assert.ok(Math.abs((await bubbleSize(childOptions[1])) - inactiveSize) < 1);
  assert.equal(await bubbleColor(childOptions[1]), inactiveColor);
  assert.equal(await bubbleAlpha(childOptions[1]), 153);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const before = await index();
  const firstPreview = await page
    .locator("[data-testid=preview-geometry]")
    .evaluate((c) => c.toDataURL());
  // Page pinch must not resize either the setup screen or the carousel.
  const cdp = await page.context().newCDPSession(page);
  await pinch(
    cdp,
    await page.locator("[data-testid=preview-geometry]").boundingBox(),
  );
  await pinch(cdp, await rail.boundingBox());
  await centered();
  assert.equal(await index(), before);
  // Long finger drag: selection follows the visible center before release.
  const box = await rail.boundingBox();
  const x = box.x + box.width * 0.91,
    y = box.y + box.height / 2;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let i = 1; i <= 20; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x - (box.width * 0.8 * i) / 20, y }],
    });
    await page.waitForTimeout(22);
    await followsCenter();
  }
  const visibleBeforeRelease = await index();
  assert.ok(
    visibleBeforeRelease >= before + 2,
    "selection follows the finger across multiple options",
  );
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.waitForTimeout(500);
  await centered();
  assert.equal(
    await index(),
    visibleBeforeRelease,
    "no momentum-based selection after release",
  );
  assert.notEqual(
    await page
      .locator("[data-testid=preview-geometry]")
      .evaluate((c) => c.toDataURL()),
    firstPreview,
  );
  const swiped = await index();
  await page.getByRole("button", { name: "Меньше деталей" }).tap();
  await centered();
  assert.equal(await index(), swiped - 1);
  // Tap the neighbor, keyboard endpoints, and preserve center on resize.
  const current = await index();
  await options.nth(current + 1).tap();
  await centered();
  assert.equal(await index(), current + 1);
  await selected().press("End");
  await centered();
  assert.equal(await index(), (await options.count()) - 1);
  assert.ok(
    await page.getByRole("button", { name: "Больше деталей" }).isDisabled(),
  );
  await page.screenshot({ path: ".picker-mobile.png" });
  const start = await page
    .getByRole("button", { name: "Начать игру" })
    .boundingBox();
  assert.ok(start.y + start.height <= 844);
  await page.setViewportSize({ width: 1280, height: 800 });
  await centered();
  const denseGrid = (await selected().getAttribute("aria-label")).match(
    /(\d+) × (\d+)/,
  );
  await expectCrispGrid(Number(denseGrid[1]), Number(denseGrid[2]));
  await selected().press("Home");
  await centered();
  assert.equal(await index(), 0);
  assert.ok(
    await page.getByRole("button", { name: "Меньше деталей" }).isDisabled(),
  );
  await page.screenshot({ path: ".picker-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await centered();
  const label = await selected().getAttribute("aria-label");
  await page.getByRole("button", { name: "Начать игру" }).click();
  const progress = page.getByRole("progressbar", {
    name: "Прогресс сборки",
  });
  await progress.waitFor();
  assert.equal(
    await progress.getAttribute("aria-valuemax"),
    String(Math.max(1, Number(label.match(/^\d+/)[0]) - 1)),
  );
  // The field keeps its own two-finger camera zoom without page zoom.
  const field = page.getByLabel("Игровое поле", { exact: true });
  const base = page.locator(
    "main > canvas[aria-hidden]:not([data-testid=drag-layer])",
  );
  await page.waitForFunction(
    () =>
      document.querySelector(
        "main > canvas[aria-hidden]:not([data-testid=drag-layer])",
      )?._cameraZoom > 0,
  );
  const initialCameraZoom = await base.evaluate((canvas) => canvas._cameraZoom);
  await pinch(cdp, await field.boundingBox());
  await page.waitForFunction(
    (previous) =>
      document.querySelector(
        "main > canvas[aria-hidden]:not([data-testid=drag-layer])",
      )._cameraZoom > previous,
    initialCameraZoom,
  );
  assert.deepEqual(errors, []);
  const highDpr = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
  });
  await highDpr.goto(url);
  await openCollection(highDpr, "kids");
  await highDpr
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Подводный мир" })
    .click();
  await highDpr
    .getByRole("radiogroup", { name: "Количество деталей" })
    .getByRole("radio", { name: "35 деталей, 7 × 5" })
    .click();
  await expectCrispGrid(7, 5, highDpr);
  await highDpr.screenshot({ path: ".picker-grid-desktop.png" });
  await highDpr.close();
  console.log(
    "Live centered selection, deterministic release, click, arrows, keyboard, resize, grid redraw, page zoom prevention and game pinch passed",
  );
} finally {
  await browser.close();
}
