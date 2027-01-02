import { openCollection } from "./collection-test-helpers.mjs";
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
  page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]:not(:disabled)",
    )
    .filter({ hasText: name });
const start = async (name, grid) => {
  await openCollection(page, name.endsWith(".webp") ? "custom" : "nature");
  await card(name).first().tap();
  const startButton = page.getByRole("button", { name: "Начать игру" });
  const newParty = page.getByRole("button", {
    name: "Новая игра",
    exact: true,
  });
  await startButton.or(newParty).waitFor();
  if (await newParty.isVisible()) await newParty.tap();
  await startButton.waitFor();
  if (grid) {
    const selector = page.getByRole("radiogroup", {
      name: "Количество деталей",
    });
    const preview = page.locator("[data-testid=preview-geometry]");
    const before = await preview.evaluate((c) => c.toDataURL());
    const picture = page.getByTestId("preview-picture");
    const pictureBefore = await picture.evaluate((c) => c.toDataURL());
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
      assert.equal(await picture.evaluate((c) => c.toDataURL()), pictureBefore);
      assert.match(
        await preview.getAttribute("aria-label"),
        /Предпросмотр сетки/,
      );
    }
  }
  await page.getByRole("button", { name: "Начать игру" }).tap();
  await page.locator("[data-testid=progress-track]").waitFor();
};
const deleteParty = async (name) => {
  await page
    .getByRole("button", { name: new RegExp("Удалить игру: " + name) })
    .first()
    .tap();
  await page
    .getByRole("dialog", { name: "Удалить игру?" })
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
    .getByTestId("collection-nature")
    .getByRole("progressbar", { name: "Собрано 1 из 4" })
    .waitFor();
  assert.equal(await page.getByTestId("collection-card").count(), 4);
  await page
    .getByTestId("collection-architecture")
    .getByRole("progressbar", { name: "Собрано 0 из 3" })
    .waitFor();
  await openCollection(page, "architecture");
  const architecturePanel = page.locator(
    "[data-testid=library-panel][data-active=true]",
  );
  assert.equal(await architecturePanel.getByTestId("library-card").count(), 3);
  assert.equal(
    await architecturePanel.getByTestId("library-delete").count(),
    0,
  );
  assert.equal(await page.getByTestId("add-image").count(), 0);
  for (const name of [
    "Каналы Амстердама",
    "Марокканский дворик",
    "Старинная площадь",
  ]) {
    const thumb = card(name).locator("img");
    await thumb.scrollIntoViewIfNeeded();
    await thumb.evaluate((image) => image.decode());
  }
  await card("Каналы Амстердама").tap();
  await page.getByRole("radiogroup", { name: "Количество деталей" }).waitFor();
  await page.getByRole("button", { name: "Вернуться в галерею" }).tap();
  await card("Каналы Амстердама").waitFor();
  await openCollection(page, "nature");
  await card("Горное озеро").waitFor();
  assert.equal(await tab("Галерея").getAttribute("aria-pressed"), "true");
  await tab("Мои игры").tap();
  await card("Горное озеро").waitFor();
  assert.match(await card("Горное озеро").innerText(), /33%/);
  console.log("Legacy party migrated intact");
  await card("Японский сад").waitFor();
  assert.match(await card("Японский сад").innerText(), /80%/);
  const oldProgress = card("Японский сад").getByRole("progressbar");
  assert.equal(await oldProgress.getAttribute("aria-valuenow"), "4");
  assert.equal(await oldProgress.getAttribute("aria-valuemax"), "5");
  await page.reload();
  await openCollection(page, "nature");
  await card("Японский сад").waitFor();
  assert.equal(await tab("Галерея").getAttribute("aria-pressed"), "true");
  await tab("Мои игры").tap();
  await card("Японский сад").waitFor();
  assert.match(await card("Японский сад").innerText(), /80%/);
  const completed = page.getByRole("region", { name: "Завершённые игры" });
  await completed.waitFor();
  async function assertCompletedLayout() {
    // The completed section belongs to the scrolling library, never the
    // fixed full-screen view. Its heading must sit above the card grid.
    const metrics = await completed.evaluate((section) => {
      const heading = section.querySelector("h2").getBoundingClientRect();
      const grid = section
        .querySelector("[data-testid=library-grid]")
        .getBoundingClientRect();
      const card = section
        .querySelector("[data-testid=library-card]")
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
  assert.equal(
    await completed.locator("[data-testid=library-card-main]").count(),
    1,
  );
  assert.match(await completed.innerText(), /Доломиты/);
  assert.match(await completed.innerText(), /Собрано/);
  assert.equal(
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
      )
      .last()
      .innerText(),
    await card("Доломиты").innerText(),
  );
  await tab("Галерея").tap();
  await card("Доломиты").waitFor();
  const galleryTitles = await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main] strong",
    )
    .allTextContents();
  assert.deepEqual(
    galleryTitles.slice(0, 3).sort(),
    ["Горное озеро", "Доломиты", "Японский сад"].sort(),
    "started and completed images precede unplayed images",
  );
  assert.equal(
    galleryTitles[2],
    "Доломиты",
    "started images precede completed ones",
  );
  const garden = card("Японский сад");
  const badge = garden.locator("..").getByTestId("library-progress-badge");
  await badge.waitFor();
  assert.equal(await badge.innerText(), "80%");
  const done = card("Доломиты")
    .locator("..")
    .getByRole("img", { name: "Уже собрано" });
  await done.waitFor();
  const markerStyle = (marker) =>
    marker.evaluate((el) => {
      const {
        backgroundColor,
        height,
        borderRadius,
        boxShadow,
        pointerEvents,
      } = getComputedStyle(el);
      return {
        backgroundColor,
        height,
        borderRadius,
        boxShadow,
        pointerEvents,
      };
    });
  assert.deepEqual(await markerStyle(done), await markerStyle(badge));
  assert.equal((await markerStyle(done)).backgroundColor, "rgb(255, 255, 255)");
  assert.equal((await markerStyle(done)).pointerEvents, "none");
  await garden.tap();
  const prompt = page.getByTestId("resume-party");
  await prompt.waitFor();
  assert.match(await prompt.innerText(), /6 деталей/);
  assert.match(await prompt.innerText(), /80%/);
  assert.equal(await page.getByRole("radiogroup").count(), 0);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.getByRole("button", { name: "Продолжить", exact: true }).tap();
  await page.getByTestId("progress-track").waitFor();
  assert.equal(
    await page.getByTestId("progress-track").getAttribute("aria-valuenow"),
    "4",
  );
  const brandX = () =>
    page
      .getByRole("banner")
      .getByText("Пазлы", { exact: true })
      .evaluate((brand) => brand.getBoundingClientRect().left);
  const gameBrandX = await brandX();
  await page.getByRole("button", { name: "Пазлы — в галерею" }).tap();
  await page.getByTestId("progress-track").waitFor({ state: "hidden" });
  await tab("Галерея").waitFor();
  assert.equal(await tab("Галерея").getAttribute("aria-pressed"), "true");
  assert.equal(await brandX(), gameBrandX, "header title stays in place");
  await garden.tap();
  await prompt.waitFor();
  assert.match(await prompt.innerText(), /80%/);
  await page.getByRole("button", { name: "Пазлы — в галерею" }).press("Enter");
  await tab("Мои игры").tap();
  await deleteParty("Японский сад");
  await card("Горное озеро").tap();
  await page.locator("[data-testid=progress-track]").waitFor();
  assert.equal(
    await page
      .locator("[data-testid=progress-track]")
      .getAttribute("aria-valuenow"),
    "1",
  );
  await openTab("Мои игры");
  await deleteParty("Горное озеро");
  await assertCompletedLayout();
  await deleteParty("Доломиты");
  await completed.waitFor({ state: "hidden" });
  await tab("Галерея").tap();
  assert.equal(
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card]",
      )
      .count(),
    4,
  );
  assert.equal(
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-delete]",
      )
      .count(),
    0,
  );
  await openCollection(page, "kids");
  assert.equal(await page.getByTestId("library-card").count(), 10);
  assert.equal(await page.getByTestId("add-image").count(), 0);
  for (const name of [
    "Лесные друзья",
    "Весёлый паровозик",
    "Подводный мир",
    "Весёлая ферма",
    "Маленькие динозавры",
    "Город машинок",
    "Трамвай в снежном городе",
    "Цветочный сад",
    "Детская площадка",
    "Космическое путешествие",
  ]) {
    const thumb = card(name).locator("img");
    await thumb.scrollIntoViewIfNeeded();
    await thumb.evaluate((image) => image.decode());
    assert.match(await card(name).innerText(), /1448 × 1086/);
  }
  await page.getByRole("button", { name: "Назад к коллекциям" }).tap();
  await page.getByTestId("collection-grid").waitFor();
  await page
    .getByTestId("collection-nature")
    .getByRole("progressbar", { name: "Собрано 0 из 4" })
    .waitFor();
  await start("Доломиты", 1);
  await openTab("Галерея");
  await start("Доломиты", 2);
  await openTab("Мои игры");
  assert.equal(await card("Доломиты").count(), 2);
  await page.reload();
  await openCollection(page, "nature");
  await card("Доломиты").waitFor();
  assert.equal(await tab("Галерея").getAttribute("aria-pressed"), "true");
  await tab("Мои игры").tap();
  await card("Доломиты").first().waitFor();
  assert.equal(await card("Доломиты").count(), 2);
  console.log("Two independent parties survive reload");
  await tab("Галерея").tap();
  await openCollection(page, "custom");
  await page
    .locator("[data-testid=image-file-input]")
    .setInputFiles([
      "public/images/nature/japan-thumb.webp",
      "public/images/nature/mediterranean-thumb.webp",
    ]);
  await card("japan-thumb.webp").waitFor();
  await card("mediterranean-thumb.webp").waitFor();
  const addBox = await page.getByTestId("add-image").boundingBox();
  const firstBox = await card("japan-thumb.webp").boundingBox();
  assert.ok(
    addBox.x + addBox.width <= firstBox.x ||
      addBox.y + addBox.height <= firstBox.y,
  );
  await start("japan-thumb.webp", 1);
  await openTab("Галерея");
  await page
    .getByRole("button", { name: "Удалить japan-thumb.webp", exact: true })
    .tap();
  await page.getByRole("alert").waitFor();
  assert.match(
    await page.getByRole("alert").innerText(),
    /Сначала завершите или удалите незавершённые игры/,
  );
  await page.getByRole("alert").waitFor({ state: "hidden", timeout: 8000 });
  // Clicking to dismiss still works, and repeat warnings have a fresh timer.
  await page
    .getByRole("button", { name: "Удалить japan-thumb.webp", exact: true })
    .tap();
  await page.getByRole("alert").waitFor();
  await page.getByRole("alert").tap();
  await page.getByRole("alert").waitFor({ state: "hidden" });
  await tab("Мои игры").tap();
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
  await openCollection(page, "custom");
  await card("mediterranean-thumb.webp").waitFor();
  assert.equal(await card("japan-thumb.webp").count(), 0);
  // Import two hidden puzzles and complete one of them, including a second
  // active party for the same image to verify that deletion is protected.
  await page
    .getByRole("button", { name: "Добавить изображения", exact: true })
    .tap();
  await page.getByLabel("Режим импорта").selectOption("hidden");
  await page
    .locator("[data-testid=image-file-input]")
    .setInputFiles([
      "public/images/nature/japan-thumb.webp",
      "public/images/nature/mediterranean-thumb.webp",
    ]);
  await card("Сюрприз №2").waitFor();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open("keyval-store", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = reject;
    });
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    const request = store.getAll();
    request.onsuccess = () => {
      const image = request.result.find((v) => v?.name === "Сюрприз №2");
      for (const [id, finished] of [
        ["hidden-finished", true],
        ["hidden-active", false],
      ]) {
        store.put(
          {
            id,
            imageId: image.id,
            cols: 2,
            rows: 2,
            seed: 17,
            geometry: 4,
            progress: finished ? 3 : 0,
            progressVersion: 2,
            updatedAt: Date.now(),
          },
          "party-meta:" + id,
        );
        store.put(
          {
            groups: finished
              ? [{ ids: [0, 1, 2, 3], x: 0, y: 0, locked: true }]
              : [0, 1, 2, 3].map((id) => ({
                  ids: [id],
                  x: 0,
                  y: 0,
                  inPocket: true,
                })),
            edgesOnly: false,
          },
          "party-data:" + id,
        );
      }
    };
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
  await page.reload();
  await tab("Галерея").tap();
  await openCollection(page, "custom");
  const hidden = card("Сюрприз №2");
  const hiddenCard = hidden.locator("..");
  await hiddenCard.getByTestId("library-progress-badge").waitFor();
  assert.equal(
    await hiddenCard.getByTestId("library-progress-badge").innerText(),
    "0%",
  );
  assert.equal(
    await hiddenCard.getByRole("img", { name: "Уже собрано" }).count(),
    0,
  );
  await hidden.tap();
  await page.getByTestId("resume-party").waitFor();
  assert.match(await page.getByTestId("resume-party").innerText(), /0%/);
  assert.equal(await page.getByRole("radiogroup").count(), 0);
  await page.getByRole("button", { name: "Новая игра", exact: true }).tap();
  await page.getByRole("radiogroup", { name: "Количество деталей" }).waitFor();
  await page.getByRole("button", { name: "Вернуться в галерею" }).tap();
  await hidden.waitFor();
  assert.equal(
    await hidden.locator("[data-testid=surprise-placeholder]").count(),
    1,
  );
  assert.equal(
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
      )
      .first()
      .innerText(),
    await hidden.innerText(),
  );
  await page
    .getByRole("button", { name: "Удалить Сюрприз №2", exact: true })
    .tap();
  await page.getByRole("alert").waitFor();
  await page.getByRole("alert").tap();
  await tab("Мои игры").tap();
  // Choose the active party (the complete party lives in the lower section).
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-grid]",
    )
    .first()
    .getByRole("button", { name: /Удалить игру: Сюрприз №2/ })
    .tap();
  await page
    .getByRole("dialog", { name: "Удалить игру?" })
    .getByRole("button", { name: "Удалить", exact: true })
    .tap();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await tab("Галерея").tap();
  assert.match(
    await page
      .locator(
        "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
      )
      .first()
      .innerText(),
    /Сюрприз №2/,
  );
  await hiddenCard.getByRole("img", { name: "Уже собрано" }).waitFor();
  const cdp = await page.context().newCDPSession(page);
  async function swipe(fromX, toX, y) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: fromX, y }],
    });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: fromX + ((toX - fromX) * i) / 8, y }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  await swipe(325, 65, 265);
  await page
    .getByRole("button", { name: "Мои игры", exact: true, pressed: true })
    .waitFor();
  await swipe(65, 325, 265);
  await page
    .getByRole("button", { name: "Галерея", exact: true, pressed: true })
    .waitFor();
  // The CDP touch gestures above and Playwright's synthetic taps use
  // separate input sessions. Verify deletion with a fresh mobile page load.
  await cdp.detach();
  await page.reload();
  await tab("Галерея").tap();
  await openCollection(page, "custom");
  await hidden.waitFor();
  // Completed-only images use the same confirmation, with cancellation safe.
  await page
    .getByRole("button", { name: "Удалить Сюрприз №2", exact: true })
    .tap();
  const confirmImage = page.getByRole("dialog", {
    name: "Удалить изображение?",
  });
  await confirmImage.waitFor();
  await confirmImage.getByRole("button", { name: "Отмена", exact: true }).tap();
  await confirmImage.waitFor({ state: "hidden" });
  await hidden.waitFor();
  await tab("Мои игры").tap();
  await card("Сюрприз №2").waitFor();
  await tab("Галерея").tap();
  await page
    .getByRole("button", { name: "Удалить Сюрприз №2", exact: true })
    .tap();
  await confirmImage
    .getByRole("button", { name: "Удалить", exact: true })
    .tap();
  await hidden.waitFor({ state: "hidden" });
  await confirmImage.waitFor({ state: "hidden" });
  await tab("Мои игры").tap();
  assert.equal(await card("Сюрприз №2").count(), 0);
  await page.reload();
  await tab("Галерея").tap();
  await openCollection(page, "custom");
  await card("Сюрприз №1").waitFor();
  assert.equal(await hidden.count(), 0);
  await tab("Мои игры").tap();
  assert.equal(await card("Сюрприз №2").count(), 0);
  console.log(
    "Completed badges, sorting, protected/cascading deletion and touch swipes passed",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Batch upload, reference protection, confirmed deletion and persistence passed",
  );
} finally {
  await browser.close();
}
