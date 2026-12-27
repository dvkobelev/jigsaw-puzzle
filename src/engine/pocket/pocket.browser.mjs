import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
try {
  for (const [width, height, expected, manualBottom] of [
    [390, 844, 90, false],
    [1000, 800, 94, false],
    [844, 390, 70, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 2,
      hasTouch: width === 390,
    });
    await page.addInitScript((manualBottom) => {
      localStorage.setItem("mouseTolerance", "0");
      if (manualBottom) localStorage.setItem("pocketMode", "bottom");
    }, manualBottom);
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
    await page.getByRole("button", { name: "Начать игру" }).click();
    const tray = page.locator("[data-testid=pocket-track] canvas");
    await tray.waitFor();
    await page.waitForTimeout(300);
    const box = await tray.boundingBox();
    assert.equal(box.height, expected);
    const count = async () =>
      Number((await tray.getAttribute("aria-label")).match(/\d+/)[0]);
    const initial = await count();
    const snap = () => tray.evaluate((c) => c.toDataURL());
    const before = await snap();
    await page.mouse.move(box.x + 138, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 46, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.notEqual(await snap(), before);
    assert.equal(await count(), initial);
    await tray.press("Home");
    await page.waitForTimeout(100);
    const first = await tray.evaluate((c) => {
      const row = c
        .getContext("2d")
        .getImageData(0, Math.floor(c.height / 2), c.width, 1).data;
      let x = 4;
      while (x < c.width && row[x * 4 + 3] < 240) x++;
      const start = x;
      while (x < c.width && row[x * 4 + 3] >= 240) x++;
      if (start === c.width) throw new Error("No visible piece");
      return (start + x - 1) / 2 / (c.width / c.getBoundingClientRect().width);
    });
    await page.mouse.move(box.x + first, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + first, box.y - 80, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await count(), initial - 1);
    if (width === 390) {
      // Resize the same active mobile game as on device rotation.
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(200);
      assert.equal(await tray.getAttribute("data-position"), "right");
      assert.ok((await tray.boundingBox()).height > 250);
      assert.equal(await count(), initial - 1);
      const side = await tray.boundingBox();
      const old = await snap();
      await page.mouse.move(side.x + side.width / 2, side.y + 180);
      await page.mouse.down();
      await page.mouse.move(side.x + side.width / 2, side.y + 40, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(100);
      assert.notEqual(await snap(), old);
      assert.equal(await count(), initial - 1);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      assert.equal(await tray.getAttribute("data-position"), "bottom");
      assert.equal(await count(), initial - 1);
      console.log(
        "Mobile auto pocket switches sides on rotation and preserves the party",
      );
    }
    console.log(
      `${width} × ${height}: enlarged pocket, mouse scroll and contour hit passed`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
