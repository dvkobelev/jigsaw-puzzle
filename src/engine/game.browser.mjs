import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 600 },
    deviceScaleFactor: 1,
  });
  await page.goto(process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/");
  const result = await page.evaluate(async () => {
    const { game } = await import("./src/engine/game.ts");
    const { defaultBackground } =
      await import("./src/engine/rendering/colors.ts");
    document.body.innerHTML = "";
    const image = document.createElement("canvas");
    image.width = 1200;
    image.height = 800;
    const picture = image.getContext("2d");
    const gradient = picture.createLinearGradient(0, 0, 1200, 800);
    gradient.addColorStop(0, "#184b85");
    gradient.addColorStop(1, "#f5b761");
    picture.fillStyle = gradient;
    picture.fillRect(0, 0, 1200, 800);
    const base = document.createElement("canvas");
    const top = document.createElement("canvas");
    for (const canvas of [base, top]) {
      canvas.style.cssText =
        "position:absolute;left:0;top:0;width:900px;height:600px;touch-action:none;";
      document.body.append(canvas);
    }
    const ctx = base.getContext("2d");
    const clear = ctx.clearRect.bind(ctx);
    const draw = ctx.drawImage.bind(ctx);
    let draws = 0,
      area = 0;
    ctx.clearRect = (...args) => {
      draws = 0;
      area = args[2] * args[3];
      clear(...args);
    };
    ctx.drawImage = (...args) => {
      draws++;
      draw(...args);
    };
    const groups = [
      {
        ids: Array.from({ length: 600 }, (_, id) => id).filter(
          (id) => id !== 310 && id !== 599,
        ),
        x: 0,
        y: 0,
        locked: true,
      },
      { ids: [310], x: 0, y: 0, locked: false },
      { ids: [599], x: -80, y: 0, locked: false },
    ];
    const engine = game(
      base,
      top,
      image,
      30,
      20,
      123,
      groups,
      () => {},
      false,
      defaultBackground,
      4,
      {
        overlapEffect: "shadow",
      },
    );
    const frame = () => new Promise(requestAnimationFrame);
    await frame();
    const transform = (900 * 0.94) / 1200;
    const click = (id, type, offset = 0) =>
      top.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          pointerType: "mouse",
          button: 0,
          clientX:
            (900 - image.width * transform) / 2 +
            (((id % 30) + 0.5) * 40 + offset) * transform,
          clientY:
            (600 - image.height * transform) / 2 +
            (Math.floor(id / 30) + 0.5) * 40 * transform,
        }),
      );
    // Synthetic events do not own a native pointer capture.
    top.setPointerCapture = () => {};
    top.hasPointerCapture = () => false;
    click(310, "pointerdown");
    await frame();
    click(310, "pointerup");
    await frame();
    const localDraws = draws;
    const localArea = area;
    const partial = ctx.getImageData(0, 0, base.width, base.height).data;
    const glow = top
      .getContext("2d")
      .getImageData(0, 0, top.width, top.height)
      .data.some((v, i) => i % 4 === 3 && v > 0);
    engine.setBackground(defaultBackground);
    await frame();
    const fullDraws = draws;
    const full = ctx.getImageData(0, 0, base.width, base.height).data;
    const difference = full.reduce(
      (count, v, i) => count + (v !== partial[i]),
      0,
    );
    const overlayAreas = [];
    const topCtx = top.getContext("2d");
    const clearTop = topCtx.clearRect.bind(topCtx);
    topCtx.clearRect = (x, y, w, h) => {
      overlayAreas.push(w * h);
      clearTop(x, y, w, h);
    };
    click(599, "pointerdown", -80);
    await frame();
    click(599, "pointermove");
    await frame();
    click(599, "pointerup");
    await frame();
    const finalDraws = draws;
    const finalArea = area;
    const complete = groups.length === 1 && groups[0].ids.length === 600;
    engine.destroy();
    return {
      localDraws,
      localArea,
      fullDraws,
      difference,
      glow,
      finalDraws,
      finalArea,
      overlayAreas,
      complete,
    };
  });
  assert.equal(result.fullDraws, 600);
  assert.ok(result.localDraws <= 25, "only pieces near the join are redrawn");
  assert.ok(result.localArea < (900 * 600) / 10);
  assert.equal(
    result.difference,
    0,
    "partial and full repaint must be pixel-identical",
  );
  assert.ok(result.glow, "glow is visible in the first painted frame");
  assert.equal(result.finalDraws, 1, "completion draws the original picture");
  assert.equal(result.finalArea, 900 * 600);
  assert.ok(result.complete);
  assert.ok(result.overlayAreas.length > 0);
  assert.ok(
    result.overlayAreas.every((area) => area < (900 * 600) / 2),
    "drag and glow clear only their previous bounds",
  );
  console.log("600-piece anchored snap:", result);
} finally {
  await browser.close();
}
