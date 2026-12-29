import { openCollection } from "../library/collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 800, height: 1100 },
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
  await page.goto(url);
  const root = page.locator("#root");
  const menu = page.getByRole("button", { name: "Меню игры" });
  const header = page.getByRole("banner");
  const field = page.getByLabel("Игровое поле");
  const pocket = page.getByTestId("pocket-track").locator("canvas");
  async function expectFrame(padding) {
    await page.waitForFunction((padding) => {
      const rect = document.getElementById("root").getBoundingClientRect();
      return (
        rect.left === padding &&
        rect.top === padding &&
        rect.right === innerWidth - padding &&
        rect.bottom === innerHeight - padding
      );
    }, padding);
    const area = await root.boundingBox();
    const bar = await header.boundingBox();
    assert.equal(bar.x, area.x);
    assert.equal(bar.y, area.y);
    assert.equal(bar.width, area.width);
    if (await field.isVisible()) {
      const canvas = await field.boundingBox();
      const tray = await pocket.boundingBox();
      assert.equal(canvas.x, area.x);
      assert.equal(canvas.y, bar.y + bar.height);
      assert.ok(canvas.x + canvas.width <= area.x + area.width + 0.1);
      assert.ok(canvas.y + canvas.height <= area.y + area.height + 0.1);
      assert.ok(tray.x >= area.x && tray.y >= area.y);
      assert.ok(tray.x + tray.width <= area.x + area.width + 0.1);
      assert.ok(tray.y + tray.height <= area.y + area.height + 0.1);
    }
  }
  async function settings() {
    await menu.click();
    await page.getByRole("menuitem", { name: "Настройки" }).click();
    return page.getByRole("dialog", { name: "Настройки" });
  }
  const guard = (dialog) =>
    dialog.getByLabel("Защита от случайных системных жестов");
  await expectFrame(0);
  let dialog = await settings();
  assert.equal(await guard(dialog).inputValue(), "0");
  await guard(dialog).selectOption("24");
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await expectFrame(24);
  assert.ok(
    await page.evaluate(() =>
      [
        [2, 2],
        [innerWidth - 2, 2],
        [2, innerHeight - 2],
        [innerWidth - 2, innerHeight - 2],
      ].every(
        ([x, y]) =>
          !document
            .getElementById("root")
            .contains(document.elementFromPoint(x, y)),
      ),
    ),
  );
  await page.reload();
  await menu.waitFor();
  await expectFrame(24);
  await openCollection(page, "nature");
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .click();
  const radio = page
    .getByRole("radiogroup", { name: "Количество деталей" })
    .getByRole("radio", { checked: true });
  await radio.press("Home");
  for (let i = 0; i < 3; i++) await radio.press("ArrowRight");
  await page.getByRole("button", { name: "Начать игру" }).click();
  await pocket.waitFor();
  await expectFrame(24);
  const count = await pocket.getAttribute("aria-label");
  assert.match(count, /24\./);
  for (const [x, y] of [
    [4, 300],
    [796, 300],
    [400, 1096],
    [400, 4],
  ])
    await page.touchscreen.tap(x, y);
  assert.equal(await pocket.getAttribute("aria-label"), count);
  assert.equal(await page.getByRole("dialog").count(), 0);
  dialog = await settings();
  await guard(dialog).selectOption("40");
  const box = await dialog.boundingBox();
  assert.ok(
    box.x >= 40 &&
      box.y >= 40 &&
      box.x + box.width <= 760 &&
      box.y + box.height <= 1060,
  );
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await expectFrame(40);
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="pocket-track"] canvas')?.dataset
        .position === "right",
  );
  await expectFrame(40);
  assert.equal(await pocket.getAttribute("aria-label"), count);
  dialog = await settings();
  await guard(dialog).selectOption("0");
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await expectFrame(0);
  assert.equal(await pocket.getAttribute("aria-label"), count);
  assert.equal(
    await page.getByTestId("progress-track").getAttribute("aria-valuenow"),
    "0",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Edge guard: gallery, persistence, inactive corners, live resizing, dialogs, rotation and disabling passed",
  );
} finally {
  await browser.close();
}
