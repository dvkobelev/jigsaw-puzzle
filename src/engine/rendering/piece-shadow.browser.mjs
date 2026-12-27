import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 720, height: 720 } });
const url = process.argv[2] || "http://127.0.0.1:5173/jigsaw-puzzle/";
try {
  await page.goto(url);
  const mask = await page.evaluate(async () => {
    const { game } = await import("./src/engine/game.ts");
    const { createPieceShadow } =
      await import("./src/engine/rendering/piece-shadow.ts");
    const rect = new Path2D();
    rect.rect(0, 0, 100, 100);
    const halo = createPieceShadow(rect, 180, 180, 40, 100);
    const pixels = halo
      .getContext("2d")
      .getImageData(0, 0, halo.width, halo.height);
    const alpha = (x, y) => pixels.data[(y * halo.width + x) * 4 + 3];
    const center = alpha(32, 32);
    const outside = Array.from(pixels.data).filter((_, i) => i % 4 === 3);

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
    for (const [name, canvas] of [
      ["base", base],
      ["top", top],
    ]) {
      const ctx = canvas.getContext("2d");
      const draw = ctx.drawImage.bind(ctx);
      ctx.drawImage = (source, ...args) => {
        window.shadowDraws[name].push({
          width: args[2],
          alpha: ctx.globalAlpha,
          time: performance.now(),
        });
        draw(source, ...args);
      };
    }
    const groups = [
      {
        ids: Array.from({ length: 16 }, (_, id) => id).filter(
          (id) => id !== 10,
        ),
        x: 0,
        y: 0,
        locked: true,
      },
      { ids: [10], x: -100, y: -100, locked: false },
    ];
    window.shadowGame = game(base, top, image, 4, 4, 123, groups, (state) => {
      window.shadowState = state;
    });
    return { center, max: Math.max(...outside), corner: alpha(0, 0) };
  });
  assert.equal(mask.center, 0, "halo never darkens the interior");
  assert.equal(mask.corner, 0);
  assert.ok(mask.max > 35 && mask.max < 255, "soft translucent exterior");
  await page.waitForFunction(() => window.shadowDraws.base.length >= 17);
  const draws = await page.evaluate(() => window.shadowDraws.base);
  assert.equal(draws.length, 17, "only the covering piece gets an extra draw");
  assert.ok(
    draws[15].width > draws[16].width,
    "shadow painted before loose piece",
  );
  const scale = (500 * 0.94) / 400;
  const at = (world) => (500 - 400 * scale) / 2 + world * scale;
  await page.mouse.move(at(150), at(150));
  await page.mouse.down();
  await page.mouse.move(at(250), at(250), { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(
    () => window.shadowState.length === 1 && window.shadowState[0].locked,
  );
  await page.waitForFunction(() =>
    window.shadowDraws.top.some(({ alpha }) => alpha > 0 && alpha < 1),
  );
  await page.waitForTimeout(700);
  assert.ok(
    await page.evaluate(() => {
      const last = window.shadowDraws.base.at(-1);
      return last.width === undefined; // completed image drawn without any sprites
    }),
  );
  await page.evaluate(() => window.shadowGame.destroy());
  console.log(
    "Soft shadow visible on stacked piece, fades on anchoring, no halo on finished picture",
  );
} finally {
  await browser.close();
}
