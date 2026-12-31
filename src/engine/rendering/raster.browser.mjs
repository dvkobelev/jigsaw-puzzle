import { openCollection } from "../../ui/library/collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
async function openAdvanced(dialog) {
  const summary = dialog.getByText("Расширенные настройки", { exact: true });
  const rendering = dialog.getByLabel("Качество отрисовки");
  assert.ok(await dialog.getByLabel("Карман для деталей").isVisible());
  assert.ok(await dialog.getByLabel("Размер деталей в кармане").isVisible());
  assert.equal(
    await rendering.isVisible(),
    false,
    "advanced settings are collapsed by default",
  );
  assert.equal(await dialog.getByLabel("Допуск касания").isVisible(), false);
  assert.equal(
    await dialog.getByLabel("Допуск угла сцепления").isVisible(),
    false,
  );
  await summary.press("Enter");
  assert.ok(await rendering.isVisible());
  assert.ok(await dialog.getByLabel("Допуск касания").isVisible());
  assert.ok(await dialog.getByLabel("Допуск угла сцепления").isVisible());
  return summary;
}
try {
  for (const hasTouch of [false, true]) {
    const page = await browser.newPage({
      viewport: hasTouch
        ? { width: 390, height: 844 }
        : { width: 1440, height: 800 },
      hasTouch,
      deviceScaleFactor: 2,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    if (hasTouch) {
      const openSettings = async () => {
        await page.getByRole("button", { name: "Меню игры" }).click();
        await page.getByRole("menuitem", { name: "Настройки" }).click();
        return page.getByRole("dialog", { name: "Настройки" });
      };
      const settings = await openSettings();
      const rotationGesture = settings.getByLabel("Поворот деталей");
      assert.ok(await rotationGesture.isVisible());
      assert.equal(await rotationGesture.inputValue(), "single");
      await rotationGesture.selectOption("double");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("rotationGesture")),
        "double",
      );
      const summary = await openAdvanced(settings);
      assert.equal(
        await settings.getByText(/^Сейчас: \d+%$/).textContent(),
        "Сейчас: 200%",
      );
      const angular = settings.getByLabel("Допуск угла сцепления");
      assert.equal(await angular.inputValue(), "10");
      assert.equal(
        await settings.getByLabel("Дальность сцепления").inputValue(),
        "35",
      );
      await angular.press("Home");
      assert.equal(await angular.inputValue(), "0");
      assert.equal(await angular.getAttribute("aria-valuetext"), "Выкл.");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("angleTolerance")),
        "0",
      );
      await settings.getByLabel("Качество отрисовки").selectOption("100");
      await summary.click();
      assert.equal(
        await settings.getByLabel("Качество отрисовки").isVisible(),
        false,
      );
      await summary.click();
      assert.equal(
        await settings.getByLabel("Качество отрисовки").inputValue(),
        "100",
      );
      assert.equal(
        await page.evaluate(() => localStorage.getItem("renderQuality")),
        "100",
      );
      await page.reload();
      // The settings dialog is restored from its history entry on reload.
      await settings.waitFor();
      assert.equal(
        await settings.getByLabel("Поворот деталей").inputValue(),
        "double",
      );
      await openAdvanced(settings);
      assert.equal(
        await settings.getByLabel("Допуск угла сцепления").inputValue(),
        "0",
      );
      assert.equal(
        await settings.getByLabel("Качество отрисовки").inputValue(),
        "100",
      );
      assert.equal(
        await settings.getByText(/^Сейчас: \d+%$/).textContent(),
        "Сейчас: 100%",
      );
      await settings.getByLabel("Качество отрисовки").selectOption("0");
      await settings.getByRole("button", { name: "Закрыть" }).click();
    }
    await openCollection(page, "nature");
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
      )
      .filter({ hasText: "Доломиты" })
      .click();
    await page
      .getByRole("radiogroup", { name: "Количество деталей" })
      .getByRole("radio", { checked: true })
      .press("End");
    const start = Date.now();
    await page.getByRole("button", { name: "Начать игру" }).click();
    const tray = page.locator("[data-testid=pocket-track] canvas");
    await tray.waitFor();
    await page.waitForTimeout(100);
    const count = await tray.getAttribute("aria-label");
    const startTime = Date.now() - start;
    await page.getByRole("button", { name: "Меню игры" }).click();
    await page.getByRole("menuitem", { name: "Настройки" }).click();
    const dialog = page.getByRole("dialog", { name: "Настройки" });
    await openAdvanced(dialog);
    const effect = dialog.getByLabel("Тень при наложении деталей");
    assert.ok(await effect.isChecked());
    await effect.uncheck();
    assert.equal(
      await page.evaluate(() => localStorage.getItem("overlapEffect")),
      "off",
    );
    await effect.check();
    assert.equal(
      await page.evaluate(() => localStorage.getItem("overlapEffect")),
      "shadow",
    );
    const rendering = dialog.getByLabel("Качество отрисовки");
    const currentRendering = dialog.getByText(/^Сейчас: \d+%$/);
    assert.equal(await rendering.inputValue(), "0");
    assert.equal(await currentRendering.textContent(), "Сейчас: 200%");
    const field = page.getByLabel("Игровое поле");
    const expectRatio = async (ratio) => {
      await page.waitForFunction((ratio) => {
        const field = document.querySelector(
          'canvas[aria-label="Игровое поле"]',
        );
        const base = field.previousElementSibling;
        const pocket = document.querySelector(
          '[data-testid="pocket-track"] canvas',
        );
        return [field, base, pocket].every((c) => {
          const rect = c.getBoundingClientRect();
          return (
            c.width === Math.round(rect.width * ratio) &&
            c.height === Math.round(rect.height * ratio)
          );
        });
      }, ratio);
    };
    await expectRatio(2);
    const fieldBox = await field.boundingBox();
    const oldRaster = await dialog
      .getByText("Фактически:", { exact: false })
      .textContent();
    await rendering.selectOption("100");
    await expectRatio(1);
    assert.equal(await currentRendering.textContent(), "Сейчас: 100%");
    assert.deepEqual(await field.boundingBox(), fieldBox);
    assert.equal(
      await dialog.getByText("Фактически:", { exact: false }).textContent(),
      oldRaster,
    );
    await rendering.selectOption("75");
    await expectRatio(0.75);
    assert.equal(await currentRendering.textContent(), "Сейчас: 75%");
    await rendering.selectOption("0");
    await expectRatio(2);
    assert.equal(await currentRendering.textContent(), "Сейчас: 200%");
    const quality = dialog.getByLabel("Повышение чёткости мелких деталей");
    const info = dialog.getByText("Фактически:", { exact: false });
    const target = dialog.getByLabel("Целевой размер мелких деталей");
    assert.equal(await target.inputValue(), "128");
    const cacheInfo = dialog.getByText("Кэш деталей ≈", { exact: false });
    assert.deepEqual(await quality.locator("option").allTextContents(), [
      "Без увеличения",
      "Низкое",
      "Среднее",
      "Высокое (по умолчанию)",
      "Максимальное",
    ]);
    assert.match(
      await quality.getAttribute("aria-describedby"),
      /raster-quality-hint/,
    );
    const percent = async () =>
      Number((await info.textContent()).match(/(\d+)%/)[1]);
    const original = await percent();
    assert.ok(original > 100 && original <= 250);
    const before = Date.now();
    await quality.selectOption({ label: "Без увеличения" });
    assert.equal(await percent(), 100);
    assert.ok(await target.isDisabled());
    assert.match(await info.textContent(), /без увеличения/);
    await quality.selectOption({ label: "Максимальное" });
    assert.match(await info.textContent(), /увеличено/);
    const enlarged = await percent();
    assert.ok(enlarged >= original && enlarged <= 300);
    if (hasTouch) {
      const cache = Number(
        (await cacheInfo.textContent()).match(/(\d+) МиБ/)[1],
      );
      assert.ok(cache <= 92);
    }
    assert.ok(await target.isEnabled());
    await target.selectOption("64");
    assert.ok((await percent()) < enlarged);
    await target.selectOption("256");
    assert.ok((await percent()) >= enlarged);
    await target.selectOption("128");
    assert.equal(await percent(), enlarged);
    const budget = dialog.getByLabel("Лимит кэша деталей");
    await budget.selectOption(hasTouch ? "48" : "96");
    const increased = await percent();
    assert.ok(increased >= enlarged);
    if (hasTouch) assert.ok(increased > enlarged);
    await budget.selectOption("12");
    const reduced = await percent();
    assert.ok(reduced < increased);
    const reducedMemory = Number(
      (await cacheInfo.textContent()).match(/(\d+) МиБ/)[1],
    );
    assert.ok(reducedMemory <= 46);
    await budget.selectOption("0");
    assert.equal(await percent(), enlarged);
    await budget.selectOption("12");
    await target.selectOption("256");
    await dialog.getByRole("button", { name: "Закрыть" }).click();
    assert.equal(await tray.getAttribute("aria-label"), count);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("rasterQuality")),
      "300",
    );
    assert.equal(
      await page.evaluate(() => localStorage.getItem("rasterBudget")),
      "12",
    );
    assert.equal(
      await page.evaluate(() => localStorage.getItem("rasterTarget")),
      "256",
    );
    assert.deepEqual(errors, []);
    console.log(
      `${hasTouch ? "Mobile" : "Desktop"}: ${count}, default ${original}%, high ${enlarged}%, start ${startTime} ms, quality and budget rebuilds ${Date.now() - before} ms`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
