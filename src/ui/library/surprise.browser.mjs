import { openCollection } from "./collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
const card = (name) =>
  page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]:not(:disabled)",
    )
    .filter({ hasText: name });
const openImport = async () => {
  await openCollection(page, "custom");
  await page
    .getByRole("button", { name: "Добавить изображения", exact: true })
    .click();
};
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.addInitScript(() => {
    Math.random = () => 0; // deterministic two-file swap
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      this.canvas._lastSource = [source.width, source.height];
      return draw.call(this, source, ...args);
    };
  });
  await page.goto(url);
  await openImport();
  await page.getByLabel("Режим импорта").selectOption("mosaic");
  await page
    .locator("[data-testid=image-file-input]")
    .setInputFiles([
      "public/images/nature/japan.webp",
      "public/images/nature/dolomites.webp",
    ]);
  await card("Сюрприз №2").waitFor();
  assert.equal(await card("Сюрприз №1").count(), 1);
  assert.equal(await card("japan.webp").count(), 0);
  assert.equal(await card("dolomites.webp").count(), 0);
  // Both panels now scroll independently. Bring the lazy thumbnails into
  // the viewport before inspecting their decoded dimensions.
  await card("Сюрприз №2").scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("[data-testid=surprise-mosaic]")].length ===
        2 &&
      [...document.querySelectorAll("[data-testid=surprise-mosaic]")].every(
        (i) => i.complete && Math.max(i.naturalWidth, i.naturalHeight) === 8,
      ),
  );
  await page.getByRole("button", { name: "Назад к коллекциям" }).click();
  const cover = page.getByTestId("collection-custom");
  await cover.getByRole("progressbar", { name: "Собрано 0 из 2" }).waitFor();
  const mosaic = cover.getByTestId("surprise-mosaic");
  await mosaic.waitFor();
  await mosaic.evaluate((img) => img.decode());
  assert.equal(
    await mosaic.evaluate((img) =>
      Math.max(img.naturalWidth, img.naturalHeight),
    ),
    8,
  );
  await openCollection(page, "custom");
  const sources = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open("keyval-store", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const read = (key) =>
      new Promise((resolve, reject) => {
        const req = db.transaction("keyval").objectStore("keyval").get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const all = await new Promise((resolve) => {
      const req = db.transaction("keyval").objectStore("keyval").getAll();
      req.onsuccess = () => resolve(req.result);
    });
    const meta = all
      .filter((x) => x?.surpriseNumber)
      .sort((a, b) => a.surpriseNumber - b.surpriseNumber);
    const names = await Promise.all(
      meta.map(async (x) => (await read("gallery-data:" + x.id)).name),
    );
    db.close();
    return names;
  });
  assert.deepEqual(sources, ["dolomites.webp", "japan.webp"]);
  // Simulate an existing 5-cell mosaic from the previous release, including
  // a pre-surpriseMode metadata record. The original and ID must survive.
  const legacyId = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 5;
    canvas.height = 4;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#81948b";
    ctx.fillRect(0, 0, 5, 4);
    const thumbnail = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open("keyval-store", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    let id;
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    const request = store.getAll();
    request.onsuccess = () => {
      const meta = request.result.find((item) => item?.surpriseNumber === 1);
      id = meta.id;
      delete meta.thumbnailMosaicSide;
      delete meta.surpriseMode;
      store.put({ ...meta, thumbnail }, "gallery-meta:" + id);
    };
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
    return id;
  });
  await page.reload();
  await openCollection(page, "custom");
  const oldCard = card("Сюрприз №1");
  await oldCard.waitFor();
  await oldCard.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const image = [
      ...document.querySelectorAll("[data-testid=library-card-main]"),
    ]
      .find((el) => el.textContent.includes("Сюрприз №1"))
      ?.querySelector("img");
    return image?.naturalWidth === 8 && image.naturalHeight === 6;
  });
  assert.equal(
    await page.evaluate(async (id) => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("keyval-store", 1);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const read = (key) =>
        new Promise((resolve, reject) => {
          const req = db.transaction("keyval").objectStore("keyval").get(key);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      const meta = await read("gallery-meta:" + id);
      const original = await read("gallery-data:" + id);
      db.close();
      return (
        meta.thumbnailMosaicSide === 8 && original.name === "dolomites.webp"
      );
    }, legacyId),
    true,
  );
  await oldCard.click();
  const preview = page.getByTestId("preview-picture");
  await preview.waitFor();
  assert.deepEqual(await preview.evaluate((c) => c._lastSource), [8, 6]);
  await page.getByRole("button", { name: "Начать игру" }).click();
  const eye = page.getByRole("button", { name: "Образец", exact: true });
  await eye.waitFor();
  assert.ok(await eye.isDisabled());
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Мои игры" }).click();
  await card("Сюрприз №1").waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Мои игры", exact: true }).click();
  await card("Сюрприз №1").click();
  await eye.waitFor();
  assert.ok(await eye.isDisabled(), "surprise flag survives reopening");
  // Seed the last assembly state, then verify the completed dialog uses the
  // original image rather than the stored mosaic.
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Мои игры" }).click();
  await card("Сюрприз №1").waitFor();
  await page.waitForTimeout(150);
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const r = indexedDB.open("keyval-store", 1);
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    const req = store.getAll();
    req.onsuccess = () => {
      const party = req.result.find((x) => x?.imageId && x?.cols);
      store.put(
        {
          edgesOnly: false,
          groups: [
            {
              ids: Array.from({ length: party.cols * party.rows }, (_, i) => i),
              x: 0,
              y: 0,
              locked: true,
            },
          ],
        },
        "party-data:" + party.id,
      );
    };
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
  await page.reload();
  await page.getByRole("button", { name: "Мои игры", exact: true }).click();
  await card("Сюрприз №1").click();
  const result = page.getByLabel("Собранное изображение");
  await result.waitFor();
  assert.ok(Math.max(...(await result.evaluate((c) => c._lastSource))) > 8);
  await page
    .getByRole("button", { name: "Выбрать другое изображение" })
    .click();
  await openImport();
  await page
    .locator("[data-testid=image-file-input]")
    .setInputFiles("public/images/nature/mediterranean.webp");
  await card("Сюрприз №3").waitFor();
  await page
    .getByRole("button", { name: "Удалить Сюрприз №3", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Удалить изображение?" })
    .getByRole("button", { name: "Удалить", exact: true })
    .click();
  await card("Сюрприз №3").waitFor({ state: "hidden" });
  await openImport();
  await page
    .locator("[data-testid=image-file-input]")
    .setInputFiles("public/images/nature/mediterranean.webp");
  await card("Сюрприз №4").waitFor();
  await openImport();
  await page.getByLabel("Режим импорта").selectOption("hidden");
  await page
    .locator("[data-testid=image-file-input]")
    .setInputFiles([
      "public/images/nature/japan.webp",
      "public/images/nature/dolomites.webp",
    ]);
  await card("Сюрприз №6").waitFor();
  const animalOf = (n) =>
    card("Сюрприз №" + n).locator("[data-surprise-animal]");
  const hiddenAnimals = await Promise.all(
    [5, 6].map((n) => animalOf(n).getAttribute("data-surprise-animal")),
  );
  assert.notEqual(hiddenAnimals[0], hiddenAnimals[1]);
  await page.reload();
  // Saved games do not change the default gallery tab.
  await openCollection(page, "custom");
  await card("Сюрприз №5").waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Галерея", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  for (const n of [5, 6]) {
    const hidden = card("Сюрприз №" + n);
    assert.equal(await hidden.locator("img").count(), 0);
    assert.equal(
      await hidden.locator("[data-testid=surprise-placeholder]").count(),
      1,
    );
    assert.equal(
      await hidden
        .getByTestId("surprise-placeholder")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(207, 216, 210)",
    );
    assert.ok(hiddenAnimals[n - 5]);
    assert.equal(
      await animalOf(n).getAttribute("data-surprise-animal"),
      hiddenAnimals[n - 5],
    );
    assert.match(await hidden.innerText(), /≈ 1500 px/);
    assert.doesNotMatch(await hidden.innerText(), /×|webp/);
  }
  await card("Сюрприз №5").click();
  const geometry = page.getByTestId("preview-geometry");
  await geometry.waitFor();
  const hiddenPicture = page.getByTestId("preview-hidden-picture");
  const setupAnimal = hiddenPicture.locator("[data-surprise-animal]");
  assert.equal(
    await setupAnimal.getAttribute("data-surprise-animal"),
    hiddenAnimals[0],
  );
  assert.ok(await setupAnimal.isVisible());
  assert.equal(
    await preview.count(),
    0,
    "hidden mode must not render picture pixels",
  );
  assert.equal(
    await hiddenPicture.evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(207, 216, 210)",
  );
  assert.ok(
    await geometry.evaluate((c) => {
      const content = c.previousElementSibling;
      return (
        content?.matches("[data-testid=preview-hidden-picture]") &&
        getComputedStyle(c).zIndex === "1" &&
        c.getContext("2d").getImageData(0, 0, 1, 1).data[3] === 0 &&
        c._lastSource === undefined
      );
    }),
    "transparent geometry above the hidden icon",
  );
  assert.match(
    await page.locator("[data-testid=setup-info]").innerText(),
    /≈ 1500 px/,
  );
  assert.doesNotMatch(
    await page.locator("[data-testid=setup-info]").innerText(),
    /×/,
  );
  await page.getByRole("button", { name: "Начать игру" }).click();
  await eye.waitFor();
  assert.ok(await eye.isDisabled());
  const hiddenOnly = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await hiddenOnly.goto(url);
  await openCollection(hiddenOnly, "custom");
  await hiddenOnly
    .getByRole("button", { name: "Добавить изображения", exact: true })
    .click();
  await hiddenOnly.getByLabel("Режим импорта").selectOption("hidden");
  await hiddenOnly
    .getByTestId("image-file-input")
    .setInputFiles("public/images/nature/japan.webp");
  await hiddenOnly.getByText("Сюрприз №1", { exact: true }).waitFor();
  await hiddenOnly.getByRole("button", { name: "Назад к коллекциям" }).click();
  const hiddenCover = hiddenOnly.getByTestId("collection-custom");
  await hiddenCover.getByTestId("surprise-placeholder").waitFor();
  assert.equal(await hiddenCover.locator("img").count(), 0);
  await hiddenOnly.close();
  assert.deepEqual(errors, []);
  console.log(
    "Surprise import, numbering, hidden previews, persistent mode and final reveal passed",
  );
} finally {
  await browser.close();
}
