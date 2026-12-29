import { openCollection } from "./collection-test-helpers.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({
  viewport: { width: 390, height: 590 },
  hasTouch: true,
  isMobile: true,
});
const url = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
const cdp = await page.context().newCDPSession(page);
const gallery = page.getByTestId("library-panel").first();
const parties = page.getByTestId("library-panel").last();
const tab = (name) => page.getByRole("button", { name, exact: true });

async function touch(type, x, y) {
  await cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints:
      type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y }],
  });
}
async function move(fromX, fromY, toX, toY, steps = 8) {
  for (let i = 1; i <= steps; i++) {
    await touch(
      "touchMove",
      fromX + ((toX - fromX) * i) / steps,
      fromY + ((toY - fromY) * i) / steps,
    );
    await page.waitForTimeout(22);
  }
}
async function settled(index) {
  await page.waitForFunction((index) => {
    const pane = document.querySelectorAll("[data-testid=library-panel]")[
      index
    ];
    return (
      pane?.dataset.active === "true" &&
      Math.abs(pane.getBoundingClientRect().left) < 1
    );
  }, index);
}
try {
  await page.goto(url);
  await openCollection(page, "kids");
  await settled(0);
  assert.equal(await parties.getAttribute("inert"), "");

  // An ordinary vertical gesture must scroll only the current screen.
  await touch("touchStart", 205, 530);
  await move(205, 530, 200, 240);
  await touch("touchEnd");
  await page.waitForFunction(
    () => document.querySelector("[data-testid=library-panel]").scrollTop > 30,
  );
  await settled(0);
  // More built-in cards mean the vertical fling no longer necessarily hits
  // the bottom. Wait for the native inertial scroll to settle before swiping.
  const galleryScroll = await gallery.evaluate(
    (el) =>
      new Promise((resolve, reject) => {
        const start = performance.now();
        let previous = el.scrollTop;
        let stationarySince = start;
        const frame = (now) => {
          if (el.scrollTop !== previous) {
            previous = el.scrollTop;
            stationarySince = now;
          }
          if (now - stationarySince >= 250) resolve(previous);
          else if (now - start > 4000)
            reject(new Error("Gallery scroll did not settle"));
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }),
  );

  // The neighbouring page and the selected pill move while the finger is
  // still down, without changing the committed tab or opening a card.
  await touch("touchStart", 325, 280);
  await move(325, 280, 145, 280);
  await page.waitForFunction(() => {
    const [a, b] = document.querySelectorAll("[data-testid=library-panel]");
    return (
      a.getBoundingClientRect().left < -75 &&
      b.getBoundingClientRect().left > 75 &&
      b.getBoundingClientRect().left < 315
    );
  });
  assert.equal(await tab("Галерея").getAttribute("aria-pressed"), "true");
  const progress = await page
    .getByRole("navigation", { name: "Разделы библиотеки" })
    .evaluate((el) => Number(el.style.getPropertyValue("--library-progress")));
  assert.ok(progress > 0.1 && progress < 0.9);
  await move(145, 280, 45, 280, 4);
  await touch("touchEnd");
  await settled(1);
  assert.equal(await gallery.getAttribute("inert"), "");
  assert.equal(await parties.getAttribute("inert"), null);
  assert.equal(await page.getByText("Пока нет партий").count(), 1);

  // A short, slow swipe should spring back instead of changing screens.
  await touch("touchStart", 100, 300);
  await move(100, 300, 137, 300, 5);
  await page.waitForTimeout(180);
  await touch("touchEnd");
  await settled(1);
  assert.equal(await tab("Мои партии").getAttribute("aria-pressed"), "true");

  await touch("touchStart", 65, 280);
  await move(65, 280, 325, 280);
  await touch("touchEnd");
  await settled(0);
  assert.equal(await gallery.evaluate((el) => el.scrollTop), galleryScroll);
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(
    await page.getByRole("button", { name: "Начать игру" }).count(),
    0,
  );

  // Buttons use the same rail; inactive content remains non-interactive.
  await tab("Мои партии").tap();
  await settled(1);
  await tab("Галерея").tap();
  await settled(0);
  assert.equal(await gallery.evaluate((el) => el.scrollTop), galleryScroll);
  const back = await gallery
    .getByRole("button", { name: "Назад к коллекциям" })
    .boundingBox();
  assert.ok(back && back.y >= (await gallery.boundingBox()).y);
  await touch("touchStart", back.x + back.width / 2, back.y + back.height / 2);
  await touch("touchEnd");
  await gallery.getByTestId("collection-grid").waitFor();
  await touch("touchStart", 325, 280);
  await move(325, 280, 65, 280);
  await touch("touchEnd");
  await settled(1);
  await touch("touchStart", 65, 280);
  await move(65, 280, 325, 280);
  await touch("touchEnd");
  await settled(0);
  await gallery.getByTestId("collection-grid").waitFor();
  console.log(
    "Live touch progress, snap and rollback, vertical scroll, independent scroll positions and tab clicks passed",
  );
} finally {
  await cdp.detach();
  await browser.close();
}
