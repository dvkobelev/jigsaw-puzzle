import { openCollection } from "../../ui/library/collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";

const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
let release = 1;
let failUpdates = false;
const server = createServer(async (req, res) => {
  try {
    const path =
      new URL(req.url, "http://localhost").pathname.replace(
        /^\/jigsaw-puzzle\//,
        "",
      ) || "index.html";
    let content = await readFile(resolve("dist", path));
    if (path === "sw.js") {
      if (failUpdates) {
        res.writeHead(503);
        res.end();
        return;
      }
      if (release === 0)
        content = Buffer.from(
          content.toString().replace(',"update-bridge.js"', ""),
        );
      content = Buffer.concat([
        content,
        Buffer.from("\n// test release " + release),
      ]);
    }
    res.writeHead(200, {
      "Content-Type": mime[extname(path)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/jigsaw-puzzle/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "loads",
      String(Number(sessionStorage.getItem("loads") || 0) + 1),
    ),
  );
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.equal(
    await page.evaluate(
      async () =>
        (await navigator.serviceWorker.getRegistration()).updateViaCache,
    ),
    "none",
  );
  await page.waitForFunction(
    async () =>
      !!(await caches.match(
        new URL("update-protocol-marker", location.href).href,
      )),
  );
  await openCollection(page, "nature");
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .click();
  await page.getByRole("button", { name: "Начать игру" }).click();
  const tray = page.locator("[data-testid=pocket-track] canvas");
  await tray.waitFor();
  await page.waitForTimeout(300);
  const edgeFilter = page.getByRole("button", { name: "Края", exact: true });
  await edgeFilter.click();
  assert.equal(await edgeFilter.getAttribute("aria-pressed"), "true");
  const numberOfLoads = await page.evaluate(() =>
    sessionStorage.getItem("loads"),
  );
  assert.equal(
    await page.locator("[data-testid=update-notice]").count(),
    0,
    "first installation is not an update",
  );
  // The dialog must have the same inset and viewport-safe width as the
  // other dialogs, even with a short up-to-date message.
  const checkDialogLayout = async (dialog) => {
    const layout = await dialog.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const children = [...element.querySelectorAll("h1, p, button")].map(
        (child) => {
          const rect = child.getBoundingClientRect();
          return {
            left: rect.left - box.left,
            right: box.right - rect.right,
            top: rect.top - box.top,
            bottom: box.bottom - rect.bottom,
          };
        },
      );
      return {
        width: box.width,
        height: box.height,
        viewportWidth: innerWidth,
        viewportHeight: innerHeight,
        children,
      };
    });
    assert.ok(layout.width <= layout.viewportWidth - 30);
    assert.ok(layout.height <= layout.viewportHeight - 22);
    assert.ok(
      layout.children.every(
        (child) =>
          Math.min(child.left, child.right, child.top, child.bottom) >= 16,
      ),
    );
  };
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Проверить обновления" }).click();
  const currentDialog = page.getByRole("dialog", { name: "Обновление игры" });
  await currentDialog.getByText("Установлена актуальная версия.").waitFor();
  await checkDialogLayout(currentDialog);
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkDialogLayout(currentDialog);
  await page.setViewportSize({ width: 320, height: 500 });
  await checkDialogLayout(currentDialog);
  await currentDialog.getByRole("button", { name: "Закрыть" }).first().click();
  await page.setViewportSize({ width: 390, height: 844 });
  release = 2;
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Проверить обновления" }).click();
  const dialog = page.getByRole("dialog", { name: "Обновление игры" });
  await dialog.getByText("Доступна новая версия.", { exact: false }).waitFor();
  await checkDialogLayout(dialog);
  await page.waitForFunction(
    async () => !!(await navigator.serviceWorker.getRegistration()).waiting,
  );
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("loads")),
    numberOfLoads,
    "must wait for explicit confirmation",
  );
  await dialog.getByRole("button", { name: "Закрыть" }).first().click();
  await page.locator("[data-testid=update-notice]").waitFor();
  await page
    .locator("[data-testid=update-notice]")
    .getByRole("button", { name: "Обновить" })
    .click();
  await page.waitForFunction(
    (n) => Number(sessionStorage.getItem("loads")) > Number(n),
    numberOfLoads,
  );
  await tray.waitFor();
  assert.equal(await edgeFilter.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("[data-testid=update-notice]").count(), 0);
  assert.equal(
    await page.evaluate(
      async () => !!(await navigator.serviceWorker.getRegistration()).waiting,
    ),
    false,
  );
  // An update accepted in a second tab must not reload the active game.
  const second = await page.context().newPage();
  await second.goto(url);
  await second.waitForFunction(() => !!navigator.serviceWorker.controller);
  await second.getByTestId("collection-grid").waitFor();
  await second.waitForTimeout(1000);
  const loadsBeforeExternalUpdate = await page.evaluate(() =>
    sessionStorage.getItem("loads"),
  );
  release = 3;
  await second.getByRole("button", { name: "Меню игры" }).click();
  await second.getByRole("menuitem", { name: "Проверить обновления" }).click();
  const secondDialog = second.getByRole("dialog", { name: "Обновление игры" });
  await secondDialog
    .getByText("Доступна новая версия.", { exact: false })
    .waitFor();
  await secondDialog.getByRole("button", { name: "Закрыть" }).first().click();
  await second.getByRole("button", { name: "Меню игры" }).click();
  await second
    .getByRole("menuitem", { name: "Обновить игру", exact: true })
    .click();
  await page.locator("[data-testid=update-notice]").waitFor();
  await page.waitForFunction(
    async () => !(await navigator.serviceWorker.getRegistration()).waiting,
  );
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("loads")),
    loadsBeforeExternalUpdate,
  );
  await tray.waitFor();
  await page
    .locator("[data-testid=update-notice]")
    .getByRole("button", { name: "Обновить" })
    .click();
  await page.waitForFunction(
    (n) => Number(sessionStorage.getItem("loads")) > Number(n),
    loadsBeforeExternalUpdate,
  );
  await tray.waitFor();
  assert.equal(await edgeFilter.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("[data-testid=library-screen]").count(), 0);
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("jigsaw-update-party")),
    null,
  );
  await second.close();
  console.log(
    "Update in another tab preserves the active game until confirmation",
  );
  failUpdates = true;
  await page.context().setOffline(true);
  await page.reload();
  await openCollection(page, "nature");
  await page
    .locator(
      "[data-testid=library-panel][data-active=true] [data-testid=library-card-main]",
    )
    .filter({ hasText: "Доломиты" })
    .waitFor();
  await page.getByRole("button", { name: "Меню игры" }).click();
  await page.getByRole("menuitem", { name: "Проверить обновления" }).click();
  await dialog
    .getByText("Не удалось проверить обновления.", { exact: false })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Explicit PWA update, waiting worker, saved game after reload and offline launch passed",
  );
  failUpdates = false;
  await page.context().setOffline(false);
  await page.close();
  const legacy = await browser.newPage();
  release = 0;
  await legacy.goto(url);
  await legacy.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.equal(
    await legacy.evaluate(
      async () =>
        !!(await caches.match(
          new URL("update-protocol-marker", location.href).href,
        )),
    ),
    false,
  );
  await legacy.evaluate(() => {
    window.oldController = navigator.serviceWorker.controller;
  });
  await legacy.waitForTimeout(1000);
  release = 1;
  await legacy.evaluate(async () =>
    (await navigator.serviceWorker.getRegistration()).update(),
  );
  await legacy.waitForFunction(
    () => navigator.serviceWorker.controller !== oldController,
  );
  await legacy.waitForFunction(
    async () =>
      !!(await caches.match(
        new URL("update-protocol-marker", location.href).href,
      )),
  );
  assert.equal(
    await legacy.evaluate(
      async () => !!(await navigator.serviceWorker.getRegistration()).waiting,
    ),
    false,
  );
  console.log(
    "One-time upgrade from a legacy worker activates without closing the old page",
  );
} finally {
  await browser.close();
  server.close();
}
