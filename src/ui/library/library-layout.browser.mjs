import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { openCollection } from "./collection-test-helpers.mjs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
const page = await browser.newPage({
  viewport: { width: 681, height: 1000 },
  reducedMotion: "reduce",
});
const URL = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
const activePanel = page.locator(
  "[data-testid=library-panel][data-active=true]",
);
const tab = (name) => page.getByRole("button", { name, exact: true });
const back = () =>
  page.getByRole("button", { name: "Назад к коллекциям" }).click();
const gridMetrics = async () => {
  const grids = activePanel.locator(
    "[data-testid=collection-grid], [data-testid=library-grid]",
  );
  await grids.first().waitFor();
  return grids.evaluateAll((elements) =>
    elements.map((grid) => {
      const columns = getComputedStyle(grid)
        .gridTemplateColumns.split(" ")
        .map(parseFloat);
      return { count: columns.length, width: columns[0] };
    }),
  );
};

try {
  await page.goto(URL + "icon.svg");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("keyval-store", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("keyval");
      request.onsuccess = () => resolve(request.result);
      request.onerror = reject;
    });
    const canvas = document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "canvas",
    );
    canvas.width = 32;
    canvas.height = 24;
    const thumbnail = await new Promise((resolve) => canvas.toBlob(resolve));
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    for (let i = 0; i < 12; i++) {
      const id = `layout-${i}`;
      store.put(
        { id, name: `Image ${i}`, width: 32, height: 24, thumbnail },
        `gallery-meta:${id}`,
      );
      store.put(thumbnail, `gallery-data:${id}`);
      const finished = i >= 9;
      store.put(
        {
          id,
          imageId: id,
          cols: 2,
          rows: 2,
          seed: 17,
          geometry: 4,
          progress: finished ? 3 : 0,
          progressVersion: 2,
          updatedAt: i,
        },
        `party-meta:${id}`,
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
        `party-data:${id}`,
      );
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
  await page.goto(URL);
  // Model desktop scrollbars that take up layout space, even on a headless host.
  await page.addStyleTag({
    content: "[data-testid=library-panel]::-webkit-scrollbar { width: 16px; }",
  });
  await page.getByTestId("collection-kids").waitFor();
  for (const width of [667, 681, 700, 390, 900, 1100]) {
    await page.setViewportSize({ width, height: 1000 });
    const [expected] = await gridMetrics();
    if (width === 681) {
      assert.equal(expected.count, 2);
      assert.ok(
        await activePanel.evaluate(
          (el) =>
            el.offsetWidth > el.clientWidth &&
            el.scrollHeight <= el.clientHeight,
        ),
        "short collection list reserves space for the desktop scrollbar",
      );
    }
    if (width === 390) assert.equal(expected.count, 2);
    if (width === 700) assert.equal(expected.count, 3);
    for (const id of ["kids", "nature", "architecture", "custom"]) {
      await openCollection(page, id);
      assert.deepEqual(
        await gridMetrics(),
        [expected],
        `${width}px: ${id} shares the collection grid columns and widths`,
      );
      if (width === 681 && id === "custom") {
        assert.ok(
          await activePanel.evaluate((el) => el.scrollHeight > el.clientHeight),
          "custom panel has a scrollbar",
        );
      }
      await back();
    }
    await tab("Мои игры").click();
    assert.deepEqual(
      await gridMetrics(),
      [expected, expected],
      `${width}px: both party sections share collection grid columns and widths`,
    );
    await tab("Галерея").click();
  }
  console.log(
    "Gallery and party grids match with and without scrollbars across viewport widths",
  );
} finally {
  await browser.close();
}
