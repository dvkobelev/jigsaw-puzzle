import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { openCollection } from "../library/collection-test-helpers.mjs";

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
  await page.goto(process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/");
  const dialog = page.getByRole("dialog", { name: "Настройки" });
  async function settings() {
    await page.getByRole("button", { name: "Меню игры" }).tap();
    await page.getByRole("menuitem", { name: "Настройки" }).tap();
    await dialog.waitFor();
  }
  async function closeSettings() {
    await dialog.getByRole("button", { name: "Закрыть" }).tap();
    await dialog.waitFor({ state: "hidden" });
  }

  await page.getByTestId("collection-nature").waitFor();
  await settings();
  await dialog.getByText("Расширенные настройки", { exact: true }).tap();
  async function expectNoOverflow() {
    const metrics = await dialog.evaluate((element) => {
      const hints = [...element.querySelectorAll("small")].filter(
        (hint) => hint.getClientRects().length,
      );
      element.scrollLeft = 1000;
      const result = {
        horizontalOverflow: element.scrollWidth - element.clientWidth,
        scrollLeft: element.scrollLeft,
        verticalOverflow: element.scrollHeight - element.clientHeight,
        hints: hints.map((hint) => ({
          text: hint.textContent.trim(),
          whiteSpace: getComputedStyle(hint).whiteSpace,
          overflow: hint.scrollWidth - hint.clientWidth,
        })),
      };
      return result;
    });
    assert.ok(metrics.verticalOverflow > 0);
    assert.ok(metrics.horizontalOverflow <= 1, JSON.stringify(metrics));
    assert.equal(metrics.scrollLeft, 0);
    for (const hint of metrics.hints) {
      assert.equal(hint.whiteSpace, "normal", hint.text);
      assert.ok(hint.overflow <= 1, hint.text);
    }
    await dialog
      .getByLabel("Тень при наложении деталей")
      .scrollIntoViewIfNeeded();
  }
  await expectNoOverflow();
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoOverflow();
  await dialog
    .getByLabel("Защита от случайных системных жестов")
    .selectOption("24");
  await expectNoOverflow();
  await dialog
    .getByLabel("Защита от случайных системных жестов")
    .selectOption("0");
  await closeSettings();

  await openCollection(page, "nature");
  await page
    .getByTestId("library-card-main")
    .filter({ hasText: "Доломиты" })
    .tap();
  const rotationOption = page.getByLabel(/Вращение деталей/);
  await rotationOption.waitFor();
  assert.ok(await page.getByText("Одно нажатие", { exact: true }).isVisible());
  await settings();
  await dialog.getByLabel("Поворот деталей").selectOption("double");
  await closeSettings();
  assert.ok(
    await page.getByText("Двойное нажатие", { exact: true }).isVisible(),
  );
  await settings();
  await dialog.getByLabel("Поворот деталей").selectOption("single");
  await closeSettings();
  assert.ok(await page.getByText("Одно нажатие", { exact: true }).isVisible());
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
