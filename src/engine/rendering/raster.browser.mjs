import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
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
    const effect = dialog.getByLabel("Эффект наложения деталей");
    assert.equal(await effect.inputValue(), "off");
    await effect.selectOption("shadow");
    await effect.selectOption("relief");
    await effect.selectOption({ label: "То и другое" });
    assert.equal(
      await page.evaluate(() => localStorage.getItem("overlapEffect")),
      "both",
    );
    const quality = dialog.getByLabel("Разрешение мелких деталей");
    const info = dialog.getByText("Фактически:", { exact: false });
    const percent = async () =>
      Number((await info.textContent()).match(/(\d+)%/)[1]);
    const original = await percent();
    assert.ok(original > 100 && original <= 250);
    const before = Date.now();
    await quality.selectOption("100");
    assert.equal(await percent(), 100);
    await quality.selectOption("300");
    const enlarged = await percent();
    assert.ok(enlarged >= original && enlarged <= 300);
    if (hasTouch) {
      const cache = Number((await info.textContent()).match(/(\d+) МиБ/)[1]);
      assert.ok(cache <= 92);
    }
    const budget = dialog.getByLabel("Лимит кэша деталей");
    await budget.selectOption(hasTouch ? "48" : "96");
    const increased = await percent();
    assert.ok(increased >= enlarged);
    if (hasTouch) assert.ok(increased > enlarged);
    await budget.selectOption("12");
    const reduced = await percent();
    assert.ok(reduced < increased);
    const reducedMemory = Number(
      (await info.textContent()).match(/(\d+) МиБ/)[1],
    );
    assert.ok(reducedMemory <= 46);
    await budget.selectOption("0");
    assert.equal(await percent(), enlarged);
    await budget.selectOption("12");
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
    assert.deepEqual(errors, []);
    console.log(
      `${hasTouch ? "Mobile" : "Desktop"}: ${count}, default ${original}%, high ${enlarged}%, start ${startTime} ms, quality and budget rebuilds ${Date.now() - before} ms`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
