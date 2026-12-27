import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({
  viewport: { width: 720, height: 720 },
  deviceScaleFactor: 2,
});
const url = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
try {
  await page.goto(url);
  const mask = await page.evaluate(async () => {
    const { game } = await import("./src/engine/game.ts");
    const { createCoverageTest, createPieceEffect } =
      await import("./src/engine/rendering/piece-shadow.ts");
    const rect = new Path2D();
    rect.rect(0, 0, 100, 100);
    const { covered, release } = createCoverageTest();
    const tile = (x, width, path = new Path2D()) => {
      if (path !== rect) path.rect(0, 0, width, 100);
      return {
        x,
        y: 0,
        path,
        bounds: { left: 0, top: 0, right: width, bottom: 100 },
      };
    };
    const upper = tile(0, 100, rect);
    const coverage = {
      corner: covered(upper, new Set([{ ...tile(90, 100), y: 90 }])),
      edge: covered(upper, new Set([tile(4, 100)])),
      gap: covered(upper, new Set([tile(0, 48), tile(52, 48)])),
      full: covered(upper, new Set([tile(0, 50), tile(50, 50)])),
    };
    release();
    const shadow = createPieceEffect(rect, 180, 180, 40, 100, 1.5, "shadow", 4);
    const relief = createPieceEffect(rect, 180, 180, 40, 100, 1.5, "relief", 4);
    function sample(canvas) {
      return canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const pixels = sample(shadow);
    const reliefPixels = sample(relief);
    const alpha = (pixels, x, y) => pixels[(y * shadow.width + x) * 4 + 3];
    let max = 0,
      maxLight = 0,
      reliefOutside = 0;
    for (let y = 0; y < shadow.height; y++)
      for (let x = 0; x < shadow.width; x++) {
        const i = (y * shadow.width + x) * 4;
        max = Math.max(max, pixels[i + 3]);
        maxLight = Math.max(maxLight, pixels[i], pixels[i + 1], pixels[i + 2]);
        if (x < 60 || x >= 210 || y < 60 || y >= 210)
          reliefOutside = Math.max(reliefOutside, reliefPixels[i + 3]);
      }

    document.body.innerHTML = "";
    document.body.style.margin = "0";
    const image = document.createElement("canvas");
    image.width = image.height = 400;
    const picture = image.getContext("2d");
    picture.fillStyle = "#b9a493";
    picture.fillRect(0, 0, 400, 400);
    const base = document.createElement("canvas");
    const top = document.createElement("canvas");
    for (const canvas of [base, top]) {
      canvas.style.cssText =
        "position:absolute;left:0;top:0;width:500px;height:500px;touch-action:none;";
      document.body.append(canvas);
    }
    window.shadowDraws = { base: [], top: [] };
    const ids = new WeakMap();
    let nextId = 0;
    for (const [name, canvas] of [
      ["base", base],
      ["top", top],
    ]) {
      const ctx = canvas.getContext("2d");
      const draw = ctx.drawImage.bind(ctx);
      const clear = ctx.clearRect.bind(ctx);
      ctx.clearRect = (...args) => {
        window.shadowDraws[name] = [];
        if (name === "base") window.shadowClearWidth = args[2];
        clear(...args);
      };
      ctx.drawImage = (source, ...args) => {
        if (!ids.has(source)) ids.set(source, ++nextId);
        window.shadowDraws[name].push({
          id: ids.get(source),
          alpha: ctx.globalAlpha,
          sourceWidth: source.width,
          sourceHeight: source.height,
          drawnWidth: args[2] * ctx.getTransform().a,
          drawnHeight: args[3] * ctx.getTransform().d,
        });
        draw(source, ...args);
      };
    }
    const groups = [
      {
        ids: [0, 1, 2, 4, 5, 6, 8, 9],
        x: 0,
        y: 0,
        locked: true,
      },
      { ids: [10], x: -100, y: -100, locked: false },
    ];
    window.shadowGame = game(base, top, image, 4, 4, 123, groups, (state) => {
      window.shadowState = state;
    });
    return {
      coverage,
      center: alpha(pixels, 135, 135),
      max,
      maxLight,
      corner: alpha(pixels, 0, 0),
      size: shadow.width,
      reliefOutside,
      reliefEdge: alpha(reliefPixels, 61, 135),
      reliefFalloff: alpha(reliefPixels, 65, 135),
      reliefCenter: alpha(reliefPixels, 135, 135),
    };
  });
  assert.deepEqual(mask.coverage, {
    corner: false,
    edge: false,
    gap: false,
    full: true,
  });
  assert.equal(mask.center, 0, "shadow never darkens the interior");
  assert.equal(mask.corner, 0);
  assert.equal(mask.maxLight, 0, "shadow has no light halo");
  assert.ok(mask.max > 35 && mask.max < 255, "soft translucent exterior");
  assert.equal(mask.size, 270, "shadow has the requested backing resolution");
  assert.equal(mask.reliefOutside, 0, "relief cannot overspill the silhouette");
  assert.equal(mask.reliefCenter, 0, "relief does not tint the center");
  assert.ok(mask.reliefEdge >= 95, "relief adds stronger inner-edge contrast");
  assert.ok(mask.reliefFalloff > 0, "relief extends farther inside the edge");
  const draws = () =>
    page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      return window.shadowDraws;
    });
  const setMode = (mode) =>
    page.evaluate((mode) => window.shadowGame.setOverlapEffect(mode), mode);
  const pieceCount = 9;
  const shadowIndex = pieceCount - 1;
  await setMode("shadow");
  assert.equal(
    (await draws()).base.length,
    pieceCount,
    "loaded overlaps have no shadow",
  );
  const scale = (500 * 0.94) / 400;
  const at = (world) => (500 - 400 * scale) / 2 + world * scale;
  await page.mouse.move(at(150), at(150));
  await page.mouse.down();
  await page.mouse.move(at(290), at(290));
  await page.mouse.up();
  assert.equal(
    (await draws()).base.length,
    pieceCount,
    "corner overlap has no shadow",
  );
  await page.mouse.down();
  await page.mouse.move(at(350), at(350));
  assert.equal((await draws()).top.length, 1, "only the piece while dragging");
  await page.mouse.up();
  assert.equal(
    (await draws()).base.length,
    pieceCount,
    "no shadow on empty field",
  );
  await setMode("off");
  await page.mouse.down();
  await page.mouse.move(at(150), at(150));
  assert.equal(
    (await draws()).top.length,
    1,
    "no shadow over another piece while held",
  );
  await page.mouse.up();
  assert.equal(
    (await draws()).base.length,
    pieceCount,
    "stacked drop has no effect by default",
  );
  await setMode("shadow");
  const dropped = await draws();
  assert.equal(
    dropped.base.length,
    pieceCount + 1,
    "fully supported drop adds one shadow",
  );
  const halo = dropped.base[shadowIndex];
  assert.equal(halo.alpha, 1, "the settings change takes effect immediately");
  assert.ok(
    halo.drawnWidth > dropped.base[shadowIndex + 1].drawnWidth,
    "halo is below its piece",
  );
  assert.ok(
    halo.sourceWidth >= halo.drawnWidth &&
      halo.sourceHeight >= halo.drawnHeight,
  );

  const zoom = (factor) =>
    page.evaluate(
      ({ factor, center }) => {
        window.shadowGame.zoom(factor, center * 2, center * 2);
      },
      { factor, center: at(150) },
    );
  await zoom(1.05);
  assert.equal(
    (await draws()).base[shadowIndex].id,
    halo.id,
    "nearby zoom reuses the shadow",
  );
  await zoom(2);
  assert.equal(
    (await draws()).base[shadowIndex].id,
    halo.id,
    "camera navigation temporarily reuses the shadow",
  );
  await page.waitForFunction(
    ({ index, id }) => window.shadowDraws.base[index]?.id !== id,
    { index: shadowIndex, id: halo.id },
  );
  const enlarged = (await draws()).base[shadowIndex];
  assert.notEqual(
    enlarged.id,
    halo.id,
    "idle after zoom regenerates an undersized texture",
  );
  assert.ok(
    enlarged.sourceWidth >= enlarged.drawnWidth &&
      enlarged.sourceHeight >= enlarged.drawnHeight,
  );
  await zoom(1 / 2.1);

  await page.mouse.down();
  await page.waitForFunction(() =>
    window.shadowDraws.top.some(({ alpha }) => alpha > 0 && alpha < 1),
  );
  await page.waitForFunction(() => window.shadowDraws.top.length === 1);
  await page.mouse.up();
  await page.waitForFunction(
    () =>
      window.shadowClearWidth < 1000 &&
      window.shadowDraws.base.some(({ alpha }) => alpha > 0 && alpha < 1),
  );
  await page.waitForFunction(
    (id) =>
      window.shadowDraws.base.some(
        (draw) => draw.id === id && draw.alpha === 1,
      ),
    enlarged.id,
  );

  await setMode("relief");
  const relieved = (await draws()).base;
  assert.equal(relieved.length, pieceCount + 1, "relief adds one overlay");
  assert.equal(
    relieved[shadowIndex].id,
    dropped.base[shadowIndex + 1].id,
    "relief is drawn over the piece",
  );
  assert.notEqual(
    relieved[shadowIndex + 1].id,
    halo.id,
    "relief uses a different texture",
  );
  await setMode("both");
  const combined = (await draws()).base;
  assert.equal(combined.length, pieceCount + 2, "both mode draws two effects");
  assert.equal(
    combined[shadowIndex + 1].id,
    relieved[shadowIndex].id,
    "the piece is between the effects",
  );
  assert.notEqual(
    combined[shadowIndex].id,
    combined[shadowIndex + 2].id,
    "the effects use separate textures",
  );
  await setMode("off");
  assert.equal(
    (await draws()).base.length,
    pieceCount,
    "off removes the overlay immediately",
  );
  await setMode("both");
  await draws();
  await page.mouse.down();
  await page.waitForFunction(() => {
    const [shadow, piece, relief] = window.shadowDraws.top;
    return (
      piece?.alpha === 1 &&
      shadow?.alpha > 0 &&
      shadow.alpha < 1 &&
      shadow.alpha === relief?.alpha
    );
  });
  await page.mouse.move(at(250), at(250));
  await page.mouse.up();
  await page.waitForFunction(
    () => window.shadowState.length === 1 && window.shadowState[0].locked,
  );
  const snapped = await draws();
  assert.equal(snapped.base.length, pieceCount);
  assert.equal(snapped.top.length, 0, "snap does not animate any shadow");
  await page.evaluate(() => window.shadowGame.destroy());
  console.log(
    "Only overlapping, unsnapped drops get a native-resolution, reusable shadow",
  );
} finally {
  await browser.close();
}
