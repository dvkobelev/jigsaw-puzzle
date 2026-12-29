import { openCollection } from "../library/collection-test-helpers.mjs";
import { builtinFiles } from "../../library/images/builtins.generated.ts";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtemp, copyFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
const url = process.argv[2] || "http://127.0.0.1:4173/jigsaw-puzzle/";
const folder = await mkdtemp(join(tmpdir(), "puzzles-"));
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const add = () =>
  page
    .getByRole("button", { name: "Добавить изображения", exact: true })
    .click();
const dialog = page.getByRole("dialog", { name: "Добавить изображения" });
const card = (name) =>
  page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: name });
try {
  await page.goto(url);
  await openCollection(page, "nature");
  const thumb = card("Доломиты").locator("img");
  await thumb.waitFor();
  await thumb.evaluate((image) => image.decode());
  const cards = page.locator(
    "[data-testid=library-panel][data-active=true] [data-testid=library-card]",
  );
  const initialCardCount = await cards.count();
  const bounds = await thumb.boundingBox();
  assert.ok(bounds);
  await page.evaluate(() => {
    window.nativeImageDrags = 0;
    document.addEventListener("dragstart", (event) => {
      if (event.target instanceof HTMLImageElement && !event.defaultPrevented)
        window.nativeImageDrags++;
    });
  });
  // Drag a real gallery thumbnail with the mouse, not a synthetic file drop.
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(8, bounds.y + bounds.height / 2, { steps: 12 });
  await page.mouse.up();
  assert.equal(await thumb.getAttribute("draggable"), "false");
  assert.equal(await page.evaluate(() => window.nativeImageDrags), 0);
  assert.equal(await cards.count(), initialCardCount);

  // External file drops must still work, while empty/URL drops must do nothing.
  await page.getByRole("button", { name: "Мои партии", exact: true }).click();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/uri-list", location.href);
    document.querySelector("[data-testid=library-screen]").dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  assert.equal(
    await page
      .getByRole("button", { name: "Мои партии", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.evaluate(async () => {
    const blob = await (
      await fetch("./images/nature/dolomites-thumb.webp")
    ).blob();
    const data = new DataTransfer();
    data.items.add(
      new File([blob], "external-drop.webp", { type: "image/webp" }),
    );
    document.querySelector("[data-testid=library-screen]").dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await card("external-drop.webp").waitFor();
  assert.equal(await cards.count(), 1);
  await page.getByRole("heading", { name: "Пользовательские" }).waitFor();
  console.log("Internal thumbnail drag blocked; external file drop preserved");

  await add();
  await dialog
    .getByLabel("Прямая ссылка на изображение")
    .fill(url + "images/nature/japan-thumb.webp");
  await dialog.getByRole("button", { name: "Добавить по ссылке" }).click();
  await card("japan-thumb.webp").waitFor();
  await add();
  await dialog
    .getByLabel("Прямая ссылка на изображение")
    .fill(url + "index.html");
  await dialog.getByRole("button", { name: "Добавить по ссылке" }).click();
  await dialog.getByRole("alert").waitFor();
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await copyFile(
    "public/images/nature/dolomites-thumb.webp",
    join(folder, "folder.webp"),
  );
  await writeFile(join(folder, "ignore.txt"), "not an image");
  await add();
  await page.locator("[data-testid=image-folder-input]").setInputFiles(folder);
  await card("folder.webp").waitFor();
  await page.evaluate(async () => {
    const blob = await (
      await fetch("./images/nature/mediterranean-thumb.webp")
    ).blob();
    const data = new DataTransfer();
    data.items.add(new File([blob], "pasted.webp", { type: "image/webp" }));
    document.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await card("pasted.webp").waitFor();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const c = canvas.getContext("2d");
    c.fillStyle = "red";
    c.fillRect(0, 0, 32, 32);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  });
  await add();
  await dialog
    .getByRole("button", { name: "Вставить из буфера обмена" })
    .click();
  await card("Изображение-").waitFor();
  console.log(
    "URL, invalid URL, folder filtering, Ctrl+V and Clipboard API passed",
  );

  // Test the real native share protocol: a multipart navigation POST routed
  // through the installed service worker, while the browser is offline.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const manifest = await page.evaluate(
    async () => await (await fetch("./manifest.webmanifest")).json(),
  );
  assert.equal(manifest.share_target.method, "POST");
  assert.equal(manifest.share_target.params.files[0].name, "images");
  await page.evaluate(async () => {
    const blob = await (await fetch("./images/nature/japan-thumb.webp")).blob();
    const form = document.createElement("form");
    form.method = "post";
    form.enctype = "multipart/form-data";
    form.action = "./share";
    const field = document.createElement("input");
    field.type = "file";
    field.name = "images";
    field.multiple = true;
    const data = new DataTransfer();
    data.items.add(
      new File([blob], "shared-first.webp", { type: "image/webp" }),
    );
    data.items.add(
      new File([blob], "shared-second.webp", { type: "image/webp" }),
    );
    field.files = data.files;
    form.append(field);
    document.body.append(form);
    window.testShareForm = form;
  });
  await context.setOffline(true);
  // Every scanned original and thumbnail must be available offline.
  for (const { source, thumbSource, width, height } of builtinFiles) {
    const sizes = await page.evaluate(
      async (paths) => {
        const result = [];
        for (const path of paths) {
          const response = await fetch("./" + path);
          if (!response.ok)
            throw new Error("Missing offline illustration: " + path);
          const image = await createImageBitmap(await response.blob());
          result.push([image.width, image.height]);
          image.close();
        }
        return result;
      },
      [source, thumbSource],
    );
    const scale = Math.min(1, 480 / Math.max(width, height));
    assert.deepEqual(sizes, [
      [width, height],
      [
        Math.max(1, Math.round(width * scale)),
        Math.max(1, Math.round(height * scale)),
      ],
    ]);
  }
  console.log("All built-in images and thumbnails available offline");
  await page.evaluate(() => window.testShareForm.submit());
  await card("shared-first.webp").waitFor();
  await card("shared-second.webp").waitFor();
  await page.reload();
  await openCollection(page, "custom");
  await card("shared-first.webp").waitFor();
  assert.equal(await card("shared-first.webp").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Offline service-worker share POST, batch import and persistence passed",
  );
} finally {
  await browser.close();
  await rm(folder, { recursive: true, force: true });
}
