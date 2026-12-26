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
const centered = async () => {
  await page.waitForFunction(() => {
    const rail = document.querySelector(".grid-rail");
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
try {
  await page.goto(url);
  await page
    .locator(".library-card-main")
    .filter({ hasText: "Доломиты" })
    .tap();
  await rail.waitFor();
  await centered();
  const before = await index();
  const firstPreview = await page
    .locator(".setup-preview canvas")
    .evaluate((c) => c.toDataURL());
  // Native finger gesture, with momentum and snap.
  const box = await rail.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const x = box.x + box.width * 0.72,
    y = box.y + box.height / 2;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x - i * 8, y }],
    });
    await page.waitForTimeout(22);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.waitForTimeout(500);
  await centered();
  assert.ok((await index()) > before);
  assert.notEqual(
    await page.locator(".setup-preview canvas").evaluate((c) => c.toDataURL()),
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
  await selected().press("Home");
  await centered();
  assert.equal(await index(), 0);
  assert.ok(
    await page.getByRole("button", { name: "Меньше деталей" }).isDisabled(),
  );
  await page.screenshot({ path: ".picker-desktop.png" });
  const label = await selected().getAttribute("aria-label");
  await page.getByRole("button", { name: "Начать игру" }).click();
  const progress = page.getByRole("progressbar", {
    name: "Деталей в крупнейшей группе",
  });
  await progress.waitFor();
  assert.equal(
    await progress.getAttribute("aria-valuemax"),
    label.match(/^\d+/)[0],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Touch swipe, centered selection, click, arrows, keyboard, resize, grid redraw and start passed",
  );
} finally {
  await browser.close();
}
