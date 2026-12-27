import { shuffled } from "../../shared/shuffle.ts";
import assert from "node:assert/strict";
import {
  mosaicSize,
  mosaicCanvas,
  paintMosaic,
  validSurpriseMode,
  imageSurpriseMode,
  formatMegapixels,
  paintPreview,
} from "./surprise.ts";

assert.deepEqual(mosaicSize(100, 100), { width: 5, height: 5 });
assert.deepEqual(mosaicSize(1448, 1086), { width: 5, height: 4 });
assert.deepEqual(mosaicSize(1086, 1448), { width: 4, height: 5 });
assert.deepEqual(mosaicSize(6000, 1), { width: 5, height: 1 });
assert.deepEqual(mosaicSize(1, 6000), { width: 1, height: 5 });
const originals = ["a", "b", "c", "d"];
assert.deepEqual(
  shuffled(originals, () => 0),
  ["b", "c", "d", "a"],
);
assert.deepEqual(originals, ["a", "b", "c", "d"]);
assert.deepEqual(shuffled([]), []);
const drawn = [];
globalThis.document = {
  createElement() {
    return {
      getContext() {
        return { drawImage: (...args) => drawn.push(args) };
      },
    };
  },
};
const picture = { width: 1448, height: 1086 };
const mosaic = mosaicCanvas(picture);
assert.deepEqual([mosaic.width, mosaic.height], [5, 4]);
assert.deepEqual(drawn[0], [picture, 0, 0, 5, 4]);
let largeDraw;
const ctx = {
  imageSmoothingEnabled: true,
  save() {},
  restore() {
    this.imageSmoothingEnabled = true;
  },
  drawImage(...args) {
    assert.equal(this.imageSmoothingEnabled, false);
    largeDraw = args;
  },
};
paintMosaic(ctx, picture, 960, 720);
assert.notEqual(
  largeDraw[0],
  picture,
  "never paint original into a hidden preview",
);
assert.deepEqual([largeDraw[0].width, largeDraw[0].height], [5, 4]);
assert.deepEqual(largeDraw.slice(1), [0, 0, 960, 720]);
assert.equal(ctx.imageSmoothingEnabled, true);
assert.equal(validSurpriseMode("true"), "mosaic");
assert.equal(validSurpriseMode("false"), "none");
assert.equal(validSurpriseMode("hidden"), "hidden");
assert.equal(validSurpriseMode(null), "none");
assert.equal(imageSurpriseMode({ surpriseNumber: 1 }), "mosaic");
assert.equal(
  imageSurpriseMode({ surpriseNumber: 2, surpriseMode: "hidden" }),
  "hidden",
);
assert.equal(imageSurpriseMode({}), "none");
assert.equal(formatMegapixels(3480, 2330), "8,1 Мп");
assert.equal(formatMegapixels(1448, 1086), "1,6 Мп");
assert.equal(formatMegapixels(1, 1), "Менее 0,1 Мп");

const fills = [];
const hiddenCtx = {
  fillRect(...args) {
    fills.push([this.fillStyle, ...args]);
  },
  drawImage() {
    throw new Error("hidden preview must not draw source pixels");
  },
};
paintPreview(hiddenCtx, picture, 960, 720, "hidden");
paintPreview(hiddenCtx, { width: 2000, height: 1000 }, 960, 480, "hidden");
assert.deepEqual(fills, [
  ["#d5ded8", 0, 0, 960, 720],
  ["#d5ded8", 0, 0, 960, 480],
]);
console.log(
  "Surprise mosaic size, shuffled order and spoiler-safe preview passed",
);
