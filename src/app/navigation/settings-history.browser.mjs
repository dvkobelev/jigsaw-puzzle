import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { openCollection } from "../../ui/library/collection-test-helpers.mjs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const url = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
  await page.goto(url);
  const collection = page.getByTestId("collection-nature");
  await collection.waitFor();
  const menu = page.getByRole("button", { name: "Меню игры" });
  const dialog = page.getByRole("dialog", { name: "Настройки" });
  const banner = page.getByTestId("continue-last-party");
  assert.equal(await banner.count(), 0);
  async function settings() {
    await menu.tap();
    await page.getByRole("menuitem", { name: "Настройки", exact: true }).tap();
    await dialog.waitFor();
  }
  const length = await page.evaluate(() => history.length);
  await settings();
  assert.equal(page.url(), url);
  assert.equal(await page.evaluate(() => history.length), length + 1);
  await page.evaluate(() => history.back());
  await dialog.waitFor({ state: "hidden" });
  await collection.waitFor();
  await page.evaluate(() => history.forward());
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).tap();
  await dialog.waitFor({ state: "hidden" });
  await collection.waitFor();
  await settings();
  assert.equal(await page.evaluate(() => history.length), length + 1);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await openCollection(page, "nature");
  await page
    .getByTestId("library-card-main")
    .filter({ hasText: "Доломиты" })
    .tap();
  await page
    .getByRole("radiogroup", { name: "Количество деталей" })
    .getByRole("radio", { checked: true })
    .press("Home");
  await page.getByRole("button", { name: "Начать игру" }).tap();
  const progress = page.getByTestId("progress-track");
  await progress.waitFor();
  await settings();
  await page.evaluate(() => history.back());
  await dialog.waitFor({ state: "hidden" });
  await progress.waitFor();
  await menu.tap();
  await page.getByRole("menuitem", { name: "Галерея", exact: true }).tap();
  await page.getByRole("button", { name: "Назад к коллекциям" }).tap();
  await banner.waitFor();
  assert.match(await banner.innerText(), /Доломиты/);
  await page.reload();
  await banner.waitFor();
  await banner.tap();
  await progress.waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
