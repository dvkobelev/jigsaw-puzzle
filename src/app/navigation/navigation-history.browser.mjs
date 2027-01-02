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
  const historyRoute = (expected) =>
    page.waitForFunction((expected) => {
      const route = history.state?.__jigsawNavigation;
      return (
        route &&
        route.tab === expected.tab &&
        route.collection === expected.collection &&
        route.detail?.kind === expected.detail &&
        route.dialog?.kind === expected.dialog
      );
    }, expected);
  const back = () => page.evaluate(() => history.back());
  const forward = () => page.evaluate(() => history.forward());
  const root = { tab: "gallery" };
  const nature = { tab: "gallery", collection: "nature" };
  const game = { ...nature, detail: "game" };
  const parties = { tab: "parties" };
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
  await historyRoute(root);
  await collection.waitFor();
  await settings();
  assert.equal(await page.evaluate(() => history.length), length + 1);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await historyRoute(root);
  const collectionHeading = page.getByRole("heading", { name: "Природа" });
  const image = page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" });
  const setup = page.getByRole("radiogroup", { name: "Количество деталей" });
  const progress = page.getByTestId("progress-track");
  const edges = page.getByRole("button", { name: "Края", exact: true });
  const tabParties = page.getByRole("button", {
    name: "Мои игры",
    exact: true,
  });
  const tabGallery = page.getByRole("button", { name: "Галерея", exact: true });
  await openCollection(page, "nature");
  await historyRoute(nature);
  await image.tap();
  await setup.waitFor();
  await historyRoute({ ...nature, detail: "setup" });
  await back();
  await collectionHeading.waitFor();
  await back();
  await collection.waitFor();
  await openCollection(page, "nature");
  await image.tap();
  await setup.getByRole("radio", { checked: true }).press("Home");
  await page.getByRole("button", { name: "Начать игру" }).tap();
  await progress.waitFor();
  await historyRoute(game);
  await edges.tap();
  assert.equal(await edges.getAttribute("aria-pressed"), "true");
  await settings();
  await back();
  await dialog.waitFor({ state: "hidden" });
  await progress.waitFor();
  await back();
  await collectionHeading.waitFor();
  await historyRoute(nature);
  // Forward restores the same saved game, including its pocket/edge state.
  await forward();
  await progress.waitFor();
  await page.waitForFunction(
    () =>
      document
        .querySelector('[aria-label="Края"]')
        ?.getAttribute("aria-pressed") === "true",
  );
  await back();
  await collectionHeading.waitFor();
  await back();
  await banner.waitFor();
  await historyRoute(root);

  // The parties tab is one level below the root, and a party opened from
  // that tab returns there. Explicit tab changes don't grow history.
  await tabParties.tap();
  await historyRoute(parties);
  await tabGallery.tap();
  await historyRoute(root);
  await tabParties.tap();
  await historyRoute(parties);
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .tap();
  await progress.waitFor();
  await historyRoute({ ...parties, detail: "game" });
  await back();
  await page
    .getByRole("button", { name: "Мои игры", exact: true, pressed: true })
    .waitFor();
  await back();
  await banner.waitFor();
  await historyRoute(root);

  // Explicit gallery button followed by the collection's back button.
  await openCollection(page, "nature");
  await image.tap();
  await page.getByRole("button", { name: "Продолжить", exact: true }).tap();
  await progress.waitFor();
  await menu.tap();
  await page.getByRole("menuitem", { name: "Галерея", exact: true }).tap();
  await collectionHeading.waitFor();
  await historyRoute(nature);
  await page.getByRole("button", { name: "Назад к коллекциям" }).tap();
  await banner.waitFor();
  await historyRoute(root);

  await banner.tap();
  await progress.waitFor();
  await historyRoute({ ...root, detail: "game" });
  await back();
  await banner.waitFor();
  await tabParties.tap();
  await historyRoute(parties);
  await page.reload();
  await banner.waitFor();
  await historyRoute(root);
  // Pause decoding so the blocked gallery can be inspected deterministically.
  await page.evaluate(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = async (...args) => {
      await new Promise((resolve) => {
        window.releaseResumeDecode = resolve;
      });
      window.createImageBitmap = decode;
      return decode(...args);
    };
  });
  await banner.tap();
  await page.waitForFunction(
    () => typeof window.releaseResumeDecode === "function",
  );
  const collectionCard = page.getByTestId("collection-nature");
  assert.ok(await collectionCard.isDisabled());
  assert.deepEqual(
    await collectionCard.evaluate((button) => ({
      button: getComputedStyle(button).opacity,
      stack: getComputedStyle(button.parentElement).opacity,
    })),
    { button: "1", stack: "0.48" },
    "blocked collection fades as one stack, leaving its cover opaque",
  );
  await page.evaluate(() => window.releaseResumeDecode());
  await progress.waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
