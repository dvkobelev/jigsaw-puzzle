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
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const URL = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
const menu = page.getByRole("button", { name: "Меню игры" });
const openTab = async (name) => {
  await menu.tap();
  await page.getByRole("menuitem", { name, exact: true }).tap();
};
const tab = (name) => page.getByRole("button", { name, exact: true });
const card = (name) =>
  page.locator(".library-card-main").filter({ hasText: name });
const start = async (name, grid) => {
  await card(name).first().tap();
  await page.getByRole("button", { name: "Начать игру" }).waitFor();
  if (grid) {
    const selector = page.getByRole("radiogroup", {
      name: "Количество деталей",
    });
    const preview = page.locator(".setup-preview canvas");
    const before = await preview.evaluate((c) => c.toDataURL());
    const previous = await selector
      .getByRole("radio", { checked: true })
      .getAttribute("aria-label");
    await selector.getByRole("radio", { checked: true }).press("Home");
    for (let i = 0; i < grid; i++)
      await selector.getByRole("radio", { checked: true }).press("ArrowRight");
    if (
      previous !==
      (await selector
        .getByRole("radio", { checked: true })
        .getAttribute("aria-label"))
    ) {
      assert.notEqual(await preview.evaluate((c) => c.toDataURL()), before);
      assert.match(
        await preview.getAttribute("aria-label"),
        /Предпросмотр сетки/,
      );
    }
  }
  await page.getByRole("button", { name: "Начать игру" }).tap();
  await page.locator(".progress-track").waitFor();
};
const deleteParty = async (name) => {
  await page
    .getByRole("button", { name: new RegExp("Удалить партию: " + name) })
    .first()
    .tap();
  await page
    .getByRole("dialog", { name: "Удалить партию?" })
    .getByRole("button", { name: "Удалить", exact: true })
    .tap();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
};
try {
  // Seed the exact legacy storage schema before the app starts.
  await page.goto(URL + "icon.svg");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open("keyval-store", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("keyval");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const tx = db.transaction("keyval", "readwrite"),
      store = tx.objectStore("keyval");
    store.put({ cols: 2, rows: 2, seed: 17, geometry: 1 }, "config");
    store.put(
      [
        { ids: [0, 1], x: 0, y: 0, locked: true },
        { ids: [2], x: -1500, y: 0 },
        { ids: [3], x: 3900, y: 0 },
      ],
      "groups",
    );
    store.put(false, "edgesOnly");
    // A gallery-era party using the old largest-group metric.
    store.put(
      {
        id: "old-multiple-groups",
        imageId: "builtin:japan",
        cols: 3,
        rows: 2,
        seed: 17,
        geometry: 4,
        progress: 3,
        elapsedMs: 12000,
        updatedAt: 12345,
      },
      "party-meta:old-multiple-groups",
    );
    store.put(
      {
        groups: [
          { ids: [0, 1, 2], x: 0, y: 0, locked: true },
          { ids: [3, 4, 5], x: 0, y: 200 },
        ],
        edgesOnly: false,
      },
      "party-data:old-multiple-groups",
    );
    // A newer completed party should still be below the active games.
    store.put(
      {
        id: "completed-party",
        imageId: "builtin:dolomites",
        cols: 2,
        rows: 2,
        seed: 17,
        geometry: 4,
        progress: 3,
        progressVersion: 2,
        updatedAt: Date.now(),
      },
      "party-meta:completed-party",
    );
    store.put(
      {
        groups: [{ ids: [0, 1, 2, 3], x: 0, y: 0, locked: true }],
        edgesOnly: false,
      },
      "party-data:completed-party",
    );
    await new Promise((r, j) => {
      tx.oncomplete = r;
      tx.onerror = j;
    });
    db.close();
  });
  await page.goto(URL);
  await page
    .getByRole("button", { name: "Мои партии", exact: true, pressed: true })
    .waitFor();
  await card("Горное озеро").waitFor();
  assert.match(await card("Горное озеро").innerText(), /33%/);
  console.log("Legacy party migrated intact");
  await card("Японский сад").waitFor();
  assert.match(await card("Японский сад").innerText(), /80%/);
  const oldProgress = card("Японский сад").getByRole("progressbar");
  assert.equal(await oldProgress.getAttribute("aria-valuenow"), "4");
  assert.equal(await oldProgress.getAttribute("aria-valuemax"), "5");
  await page.reload();
  await card("Японский сад").waitFor();
  assert.match(await card("Японский сад").innerText(), /80%/);
  const completed = page.getByRole("region", { name: "Завершённые партии" });
  await completed.waitFor();
  async function assertCompletedLayout() {
    // The completed section belongs to the scrolling library, never the
    // fixed full-screen view. Its heading must sit above the card grid.
    const metrics = await completed.evaluate((section) => {
      const heading = section.querySelector("h2").getBoundingClientRect();
      const grid = section
        .querySelector(".library-grid")
        .getBoundingClientRect();
      const card = section
        .querySelector(".library-card")
        .getBoundingClientRect();
      return {
        position: getComputedStyle(section).position,
        display: getComputedStyle(section).display,
        headingBottom: heading.bottom,
        gridTop: grid.top,
        gridHeight: grid.height,
        cardHeight: card.height,
        cardWidth: card.width,
      };
    });
    assert.equal(metrics.position, "static");
    assert.equal(metrics.display, "block");
    assert.ok(metrics.headingBottom <= metrics.gridTop);
    assert.ok(metrics.cardHeight < metrics.cardWidth * 2.5);
    assert.equal(metrics.gridHeight, metrics.cardHeight);
  }
  await assertCompletedLayout();
  assert.equal(await completed.locator(".library-card-main").count(), 1);
  assert.match(await completed.innerText(), /Доломиты/);
  assert.match(await completed.innerText(), /Собрано/);
  assert.equal(
    await page.locator(".library-card-main").last().innerText(),
    await card("Доломиты").innerText(),
  );
  await deleteParty("Японский сад");
  await card("Горное озеро").tap();
  await page.locator(".progress-track").waitFor();
  assert.equal(
    await page.locator(".progress-track").getAttribute("aria-valuenow"),
    "1",
  );
  await openTab("Мои партии");
  await deleteParty("Горное озеро");
  await assertCompletedLayout();
  await deleteParty("Доломиты");
  await completed.waitFor({ state: "hidden" });
  await tab("Галерея").tap();
  assert.equal(await page.locator(".library-card").count(), 4);
  assert.equal(await page.locator(".library-delete").count(), 0);
  const addBox = await page.locator(".add-image").boundingBox(),
    firstBox = await page.locator(".library-card").first().boundingBox();
  assert.ok(
    addBox.x + addBox.width <= firstBox.x,
    "add card must not overlap the first image",
  );
  await start("Доломиты", 1);
  await openTab("Галерея");
  await start("Доломиты", 2);
  await openTab("Мои партии");
  assert.equal(await card("Доломиты").count(), 2);
  await page.reload();
  await card("Доломиты").first().waitFor();
  assert.equal(await card("Доломиты").count(), 2);
  console.log("Two independent parties survive reload");
  await tab("Галерея").tap();
  await page
    .locator(".image-file-input")
    .setInputFiles([
      "public/images/japan-thumb.webp",
      "public/images/mediterranean-thumb.webp",
    ]);
  await card("japan-thumb.webp").waitFor();
  await card("mediterranean-thumb.webp").waitFor();
  await start("japan-thumb.webp", 1);
  await openTab("Галерея");
  await page
    .getByRole("button", { name: "Удалить japan-thumb.webp", exact: true })
    .tap();
  await page.getByRole("alert").waitFor();
  assert.match(
    await page.getByRole("alert").innerText(),
    /Сначала удалите партии/,
  );
  await page.getByRole("alert").waitFor({ state: "hidden", timeout: 8000 });
  // Clicking to dismiss still works, and repeat warnings have a fresh timer.
  await page
    .getByRole("button", { name: "Удалить japan-thumb.webp", exact: true })
    .tap();
  await page.getByRole("alert").waitFor();
  await page.getByRole("alert").tap();
  await page.getByRole("alert").waitFor({ state: "hidden" });
  await tab("Мои партии").tap();
  await deleteParty("japan-thumb.webp");
  await tab("Галерея").tap();
  await page
    .getByRole("button", { name: "Удалить japan-thumb.webp", exact: true })
    .tap();
  await page
    .getByRole("dialog", { name: "Удалить изображение?" })
    .getByRole("button", { name: "Удалить", exact: true })
    .tap();
  await card("japan-thumb.webp").waitFor({ state: "hidden" });
  await page.reload();
  await tab("Галерея").tap();
  await card("mediterranean-thumb.webp").waitFor();
  assert.equal(await card("japan-thumb.webp").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Batch upload, reference protection, confirmed deletion and persistence passed",
  );
} finally {
  await browser.close();
}
