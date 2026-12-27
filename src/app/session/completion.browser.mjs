import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const url = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const menu = page.getByRole("button", { name: "Меню игры" });
const openTab = async (name) => {
  await menu.click();
  await page.getByRole("menuitem", { name, exact: true }).click();
};
const card = page
  .locator(
    "[data-testid=library-panel][data-active=true][aria-label=Партии] [data-testid=library-card-main]",
  )
  .filter({ hasText: "Доломиты" });
const board = page.getByLabel("Игровое поле");
const result = page.getByRole("dialog", { name: "Пазл собран!" });
const getSaved = () =>
  page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("keyval-store");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const result = await new Promise((resolve, reject) => {
      const req = db
        .transaction("keyval")
        .objectStore("keyval")
        .get("party-meta:finish-test");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  });
try {
  await page.goto(url + "icon.svg");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("keyval-store", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("keyval");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    store.put(true, "gallery-migrated");
    store.put(
      {
        id: "finish-test",
        imageId: "builtin:dolomites",
        cols: 2,
        rows: 2,
        seed: 17,
        geometry: 4,
        progress: 3,
        elapsedMs: 65000,
        updatedAt: Date.now(),
      },
      "party-meta:finish-test",
    );
    store.put(
      {
        groups: [
          { ids: [0, 1, 2], x: 0, y: 0, locked: true },
          { ids: [3], x: 0, y: -300, locked: false },
        ],
        edgesOnly: false,
      },
      "party-data:finish-test",
    );
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
  await page.goto(url);
  await page.getByRole("button", { name: "Мои партии", exact: true }).click();
  await card.click();
  await board.waitFor();
  await page.waitForTimeout(1200);
  await openTab("Мои партии");
  await card.waitFor();
  await page.waitForTimeout(200);
  const paused = (await getSaved()).elapsedMs;
  assert.ok(paused >= 66000);
  await page.waitForTimeout(1100);
  assert.equal((await getSaved()).elapsedMs, paused);
  // Resume, then actually drag the one remaining piece into place.
  await card.click();
  await board.waitFor();
  await page.waitForTimeout(300);
  const box = await board.boundingBox();
  const scale = 0.94 * Math.min(box.width / 1448, box.height / 1086);
  const ox = box.x + (box.width - 1448 * scale) / 2;
  const oy = box.y + (box.height - 1086 * scale) / 2;
  await page.mouse.move(ox + 1086 * scale, oy + (814.5 - 300) * scale);
  await page.mouse.down();
  await page.mouse.move(ox + 1086 * scale, oy + 814.5 * scale, { steps: 12 });
  await page.mouse.up();
  await result.waitFor();
  assert.match(await result.innerText(), /Время игры/);
  assert.match(await result.innerText(), /1 мин/);
  assert.equal(await result.getByLabel("Собранное изображение").count(), 1);
  const completed = await getSaved();
  assert.equal(completed.progress, 3);
  assert.equal(completed.progressVersion, 2);
  assert.ok(completed.elapsedMs >= paused);
  await page.waitForTimeout(1000);
  assert.equal((await getSaved()).elapsedMs, completed.elapsedMs);
  // The dialog stays usable in portrait and opens the gallery.
  await page.setViewportSize({ width: 390, height: 844 });
  const button = result.getByRole("button", {
    name: "Выбрать другое изображение",
  });
  const bounds = await button.boundingBox();
  assert.ok(bounds.y + bounds.height <= 844);
  await button.click();
  await page
    .getByRole("button", { name: "Галерея", exact: true, pressed: true })
    .waitFor();
  await page.getByRole("button", { name: "Мои партии", exact: true }).click();
  assert.match(await card.innerText(), /Собрано/);
  await page.reload();
  await page.getByRole("button", { name: "Мои партии", exact: true }).click();
  await card.click();
  await result.waitFor();
  assert.equal((await getSaved()).elapsedMs, completed.elapsedMs);
  await result.getByRole("button", { name: "Закрыть" }).click();
  await openTab("Начать заново");
  await page
    .getByRole("dialog", { name: "Начать заново?" })
    .getByRole("button", { name: "Начать заново" })
    .click();
  await page.waitForTimeout(300);
  const restart = await getSaved();
  assert.ok(restart.progress === 0 && restart.elapsedMs < 1000);
  assert.deepEqual(errors, []);
  console.log(
    "Completion, elapsed time persistence, gallery, reopen and restart passed",
  );
} finally {
  await browser.close();
}
