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
  page.locator("[data-testid=library-card-main]").filter({ hasText: name });
try {
  await page.goto(url);
  await add();
  await dialog
    .getByLabel("Прямая ссылка на изображение")
    .fill(url + "images/japan-thumb.webp");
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
    "public/images/dolomites-thumb.webp",
    join(folder, "folder.webp"),
  );
  await writeFile(join(folder, "ignore.txt"), "not an image");
  await add();
  await page.locator("[data-testid=image-folder-input]").setInputFiles(folder);
  await card("folder.webp").waitFor();
  await page.evaluate(async () => {
    const blob = await (
      await fetch("./images/mediterranean-thumb.webp")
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
    const blob = await (await fetch("./images/japan-thumb.webp")).blob();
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
  await page.evaluate(() => window.testShareForm.submit());
  await card("shared-first.webp").waitFor();
  await card("shared-second.webp").waitFor();
  await page.reload();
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
