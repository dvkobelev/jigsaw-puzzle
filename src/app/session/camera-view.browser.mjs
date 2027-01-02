import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { openCollection } from "../../ui/library/collection-test-helpers.mjs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/");
  const field = page.getByLabel("Игровое поле", { exact: true });
  const banner = page.getByTestId("continue-last-party");
  const readView = () =>
    page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("keyval-store", 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const entries = await new Promise((resolve, reject) => {
          const request = db
            .transaction("keyval")
            .objectStore("keyval")
            .getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const party = entries.find((entry) => entry?.imageId && entry?.cols);
        return (
          party?.cameraView && {
            ...party.cameraView,
            updatedAt: party.updatedAt,
          }
        );
      } finally {
        db.close();
      }
    });
  const close = (a, b) =>
    !!a &&
    !!b &&
    ["centerX", "centerY", "scale"].every(
      (key) => Math.abs(a[key] - b[key]) < 1e-6,
    );
  async function waitView(predicate) {
    for (let i = 0; i < 80; i++) {
      const view = await readView();
      if (view && predicate(view)) return view;
      await page.waitForTimeout(100);
    }
    throw new Error("Expected camera metadata was not saved");
  }

  await openCollection(page, "nature");
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .click();
  await page.getByRole("button", { name: "Начать игру" }).click();
  await field.waitFor();
  const initial = await waitView(() => true);
  const rect = await field.boundingBox();
  await page.mouse.move(rect.x + rect.width * 0.3, rect.y + rect.height * 0.3);
  await page.mouse.wheel(0, -180);
  const zoomed = await waitView((view) => view.scale > initial.scale);
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(
    rect.x + rect.width / 2 + 20,
    rect.y + rect.height / 2 + 20,
  );
  await page.mouse.up({ button: "middle" });
  const panned = await waitView((view) => !close(view, zoomed));
  assert.equal(panned.scale, zoomed.scale);
  // A full reload must preserve both values, without relying on React state.
  await page.reload();
  await banner.waitFor();
  await banner.click();
  await field.waitFor();
  await waitView(
    (view) => view.updatedAt > panned.updatedAt && close(view, panned),
  );
  // Exit before the debounced checkpoint. The ordinary leave path must save.
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.wheel(0, -180);
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Галерея", exact: true }).click();
  await field.waitFor({ state: "hidden" });
  const left = await waitView((view) => view.scale > panned.scale);
  await page.reload();
  await banner.waitFor();
  await banner.click();
  await field.waitFor();
  await waitView(
    (view) => view.updatedAt > left.updatedAt && close(view, left),
  );
  assert.deepEqual(errors, []);
  console.log("Camera pan and zoom survive reload and immediate exit");
} finally {
  await browser.close();
}
