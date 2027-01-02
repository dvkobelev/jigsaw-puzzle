import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundled = await build({
  entryPoints: [fileURLToPath(new URL("game.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  loader: { ".svg": "text" },
});
const { game } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundled.outputFiles[0].text).toString("base64")
);

class FakePath {
  moveTo() {}
  lineTo() {}
  bezierCurveTo() {}
  closePath() {}
  rect() {}
  arc() {}
  addPath() {}
}
let coverageReads = 0;
class Canvas {
  width = 300;
  height = 150;
  cssWidth = 900;
  cssHeight = 600;
  captures = new Set();
  dataset = {};
  ctx = {
    canvas: this,
    globalAlpha: 1,
    transform: null,
    resetTransform() {},
    clearRect() {},
    setTransform(scale, _b, _c, _d, x, y) {
      this.transform = { scale, x, y };
    },
    fillRect() {},
    strokeRect() {},
    stroke() {},
    drawImage() {},
    translate() {},
    rotate() {},
    scale() {},
    clip() {},
    fill() {},
    save() {},
    restore() {},
    isPointInPath() {
      return true;
    },
    getImageData() {
      coverageReads++;
      return { data: new Uint8ClampedArray(0) };
    },
  };
  getContext() {
    return this.ctx;
  }
  getBoundingClientRect() {
    return { width: this.cssWidth, height: this.cssHeight, left: 10, top: 50 };
  }
  setPointerCapture(id) {
    this.captures.add(id);
  }
  hasPointerCapture(id) {
    return this.captures.has(id);
  }
  releasePointerCapture(id) {
    this.captures.delete(id);
    this.onlostpointercapture?.({ pointerId: id });
  }
}
let resize,
  nextId = 0;
const frames = new Map();
globalThis.Path2D = FakePath;
globalThis.DOMMatrix = class {};
globalThis.document = { createElement: () => new Canvas() };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.devicePixelRatio = 1;
globalThis.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
});
globalThis.ResizeObserver = class {
  constructor(cb) {
    resize = cb;
  }
  observe() {}
  disconnect() {}
};
globalThis.requestAnimationFrame = (cb) => {
  frames.set(++nextId, cb);
  return nextId;
};
globalThis.cancelAnimationFrame = (id) => frames.delete(id);
function flush(now = performance.now() + 1000) {
  for (const [id, cb] of [...frames]) {
    frames.delete(id);
    cb(now);
  }
}
const base = new Canvas(),
  top = new Canvas();
const groups = [
  { ids: [0], x: -380, y: 0 },
  { ids: [1], x: 600, y: 0 },
  { ids: [2], x: -380, y: 380 },
  { ids: [3], x: 600, y: 380 },
];
let reports = 0,
  savedMargins;
const board = game(
  base,
  top,
  { width: 600, height: 400 },
  2,
  2,
  123,
  groups,
  (_groups, _complete, _filtered, _pocketCount, margins) => {
    reports++;
    savedMargins = margins;
  },
);
const e = (id, x, y, type = "touch", button = 0) => ({
  pointerId: id,
  pointerType: type,
  button,
  clientX: x + 10,
  clientY: y + 50,
  preventDefault() {},
});
const send = (event, ...args) => top["onpointer" + event](e(...args));
const equal = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
const world = (c, x, y) => ({ x: (x - c.x) / c.scale, y: (y - c.y) / c.scale });
const position = () => ({ ...base.ctx.transform });
const screen = (c, x, y) => ({ x: x * c.scale + c.x, y: y * c.scale + c.y });
flush();
let c = position();
equal(c.scale, 0.94 * Math.min(base.width / 600, base.height / 400));
equal(c.x + 300 * c.scale, base.width / 2);
equal(c.y + 200 * c.scale, base.height / 2);
const initialMargins = { ...savedMargins };
const g = groups[0],
  saved = { x: g.x, y: g.y };
const finger = screen(c, g.x + 150, g.y + 100);
send("down", 1, finger.x, finger.y);
send("move", 1, finger.x + 24, finger.y);
assert.notEqual(g.x, saved.x);
send("down", 2, finger.x + 140, finger.y + 20);
equal(g.x, saved.x);
equal(g.y, saved.y);
const before = position();
send("move", 2, finger.x + 190, finger.y + 20);
flush();
const after = position();
assert.ok(after.scale > before.scale);
const a = world(before, finger.x + 82, finger.y + 10),
  b = world(after, finger.x + 107, finger.y + 10);
equal(a.x, b.x);
equal(a.y, b.y);
send("up", 2, finger.x + 190, finger.y + 20);
send("move", 1, finger.x + 34, finger.y + 12);
send("up", 1, finger.x + 34, finger.y + 12);
flush();
assert.equal(reports, 1);
equal(g.x, saved.x);
equal(g.y, saved.y);
const panned = position();
equal(panned.x, after.x + 10);
equal(panned.y, after.y + 12);
const oldPoint = world(panned, base.width / 2, base.height / 2);
top.cssWidth = 390;
top.cssHeight = 710;
globalThis.devicePixelRatio = 2;
resize();
flush();
const resized = position(),
  newPoint = world(resized, base.width / 2, base.height / 2);
equal(resized.scale, panned.scale * 2);
equal(oldPoint.x, newPoint.x);
equal(oldPoint.y, newPoint.y);
// Render resolution changes preserve CSS zoom, world centre and saved state.
board.setRenderQuality(100);
flush();
assert.equal(base.width, 390);
assert.equal(base.height, 710);
equal(position().scale, resized.scale / 2);
const qualityCentre = world(position(), base.width / 2, base.height / 2);
equal(qualityCentre.x, newPoint.x);
equal(qualityCentre.y, newPoint.y);
board.setRenderQuality(0);
flush();
assert.equal(base.width, 780);
assert.equal(base.height, 1420);
assert.deepEqual(position(), resized);
// Resize back again, including a simulated desktop monitor DPR change.
top.cssWidth = 900;
top.cssHeight = 600;
globalThis.devicePixelRatio = 1;
resize();
flush();
c = position();
equal(c.scale, panned.scale);
equal(c.x, panned.x);
equal(c.y, panned.y);
assert.deepEqual(
  savedMargins,
  initialMargins,
  "rotation never expands the workspace",
);
assert.equal(reports, 1, "resize does not change saved party state");
const reportsAfterResize = reports;
// A pointer cancellation must restore a dragged piece instead of snapping.
const f = screen(c, g.x + 150, g.y + 100);
send("down", 3, f.x, f.y);
send("move", 3, f.x + 16, f.y + 10);
assert.notEqual(g.x, saved.x);
send("cancel", 3, f.x + 16, f.y + 10);
equal(g.x, saved.x);
equal(g.y, saved.y);
assert.equal(reports, reportsAfterResize);
// Mouse dragging still works and commits on pointer-up.
send("down", 4, f.x, f.y, "mouse");
send("move", 4, f.x + 12, f.y + 6, "mouse");
send("up", 4, f.x + 12, f.y + 6, "mouse");
assert.notEqual(g.x, saved.x);
assert.equal(reports, reportsAfterResize + 1);
const marginsBeforeZoom = { ...savedMargins };
board.fit();
flush();
equal(position().scale, 0.94 * Math.min(base.width / 600, base.height / 400));
const fitScale = position().scale;
board.zoom(0.01);
flush();
const overview = position();
equal(
  overview.scale,
  Math.min(
    base.width / (600 + 2 * savedMargins.x),
    base.height / (400 + 2 * savedMargins.y),
  ),
);
assert.ok(overview.scale < fitScale);
equal(overview.x + 300 * overview.scale, base.width / 2);
equal(overview.y + 200 * overview.scale, base.height / 2);
board.zoom(0.01);
flush();
equal(position().scale, overview.scale);
for (let i = 0; i < 3; i++) {
  for (const [width, height] of [
    [390, 710],
    [1800, 1200],
    [900, 600],
  ]) {
    top.cssWidth = width;
    top.cssHeight = height;
    resize();
    flush();
    board.zoom(0.01);
    flush();
    equal(
      position().scale,
      Math.min(
        base.width / (600 + 2 * initialMargins.x),
        base.height / (400 + 2 * initialMargins.y),
      ),
    );
    equal(position().x + 300 * position().scale, base.width / 2);
    equal(position().y + 200 * position().scale, base.height / 2);
    assert.deepEqual(savedMargins, initialMargins);
  }
}
board.zoom(2);
flush();
assert.deepEqual(
  savedMargins,
  marginsBeforeZoom,
  "zoom never changes workspace",
);
board.fit();
flush();
equal(position().scale, fitScale);
board.destroy();
console.log(
  "Touch drag, pinch, post-pinch pan, cancellation, desktop resize and mouse drag passed",
);

// Opening a saved game restores the viewport-independent camera view.
{
  const base = new Canvas(),
    top = new Canvas();
  let view,
    cameraReports = 0,
    groupReports = 0;
  const options = {
    onCameraViewChange: (next) => {
      view = next;
      cameraReports++;
    },
  };
  const savedGroups = [
    { ids: [0], x: -380, y: 0 },
    { ids: [1], x: 600, y: 0 },
    { ids: [2], x: -380, y: 380 },
    { ids: [3], x: 600, y: 380 },
  ];
  const image = { width: 600, height: 400 };
  const make = (base, top, extra) =>
    game(
      base,
      top,
      image,
      2,
      2,
      123,
      savedGroups,
      () => groupReports++,
      false,
      undefined,
      4,
      extra,
    );
  const first = make(base, top, options);
  assert.deepEqual(view, first.getCameraView());
  const fitView = view;
  first.zoom(2, 100, 160);
  const zoomed = view;
  assert.ok(zoomed.scale > fitView.scale);
  top.onpointerdown(e(90, 300, 240, "mouse", 1));
  top.onpointermove(e(90, 340, 270, "mouse", 1));
  top.onpointerup(e(90, 340, 270, "mouse", 1));
  const savedView = view;
  assert.notDeepEqual(savedView, zoomed);
  assert.ok(cameraReports >= 3);
  assert.equal(groupReports, 1, "camera navigation does not report groups");
  first.destroy();
  const nextBase = new Canvas(),
    nextTop = new Canvas();
  nextTop.cssWidth = 390;
  nextTop.cssHeight = 710;
  globalThis.devicePixelRatio = 2;
  const restored = make(nextBase, nextTop, {
    ...options,
    cameraView: savedView,
  });
  const actual = restored.getCameraView();
  equal(actual.centerX, savedView.centerX);
  equal(actual.centerY, savedView.centerY);
  equal(actual.scale, savedView.scale);
  assert.deepEqual(view, actual);
  restored.fit();
  assert.notDeepEqual(view, actual, "fit is also persisted");
  restored.destroy();
  globalThis.devicePixelRatio = 1;
}
console.log(
  "Camera view is restored on engine recreation without group writes",
);

// A large mobile puzzle keeps its world-space dimensions while using less
// backing memory, and releases all cached canvases when a new game starts.
const sprites = [];
globalThis.document = {
  createElement: () => {
    const canvas = new Canvas();
    sprites.push(canvas);
    return canvas;
  },
};
globalThis.matchMedia = (query) => ({
  matches: query === "(pointer: coarse)",
  addEventListener() {},
  removeEventListener() {},
});
const mobileBase = new Canvas(),
  mobileTop = new Canvas();
mobileBase.cssWidth = mobileTop.cssWidth = 390;
mobileBase.cssHeight = mobileTop.cssHeight = 700;
let logicalDraw;
mobileBase.ctx.drawImage = (...args) => {
  if (args.length === 5) logicalDraw = args;
};
const mobile = game(
  mobileBase,
  mobileTop,
  { width: 6000, height: 3000 },
  40,
  25,
  100,
  undefined,
  () => {},
);
flush();
assert.equal(sprites.length, 1000);
assert.ok(
  sprites.reduce((total, s) => total + s.width * s.height, 0) <= 24_000_000,
);
assert.ok(
  logicalDraw[0].width < logicalDraw[3] &&
    logicalDraw[0].height < logicalDraw[4],
);
mobile.destroy();
assert.ok(sprites.every((s) => s.width === 0 && s.height === 0));
console.log("1000-piece mobile sprite budget and cleanup passed");

// A small source benefits from supersampled edges and relief. Quality changes
// reuse the same canvases, preserve logical positions and obey mobile limits.
sprites.length = 0;
const smallBase = new Canvas(),
  smallTop = new Canvas();
let smallInfo;
let reportedGroups;
const smallGame = game(
  smallBase,
  smallTop,
  { width: 1448, height: 1086 },
  36,
  27,
  73,
  undefined,
  (groups) => {
    reportedGroups = groups;
  },
  false,
  undefined,
  4,
  {
    rasterQuality: 250,
    onRasterInfo: (info) => {
      smallInfo = info;
    },
  },
);
flush();
assert.ok(smallInfo.scale > 1 && smallInfo.pixels <= 24_000_000);
const initialWidth = sprites[0].width;
const oldGroups = JSON.stringify(reportedGroups);
const oldCamera = { ...smallBase.ctx.transform };
const firstSprite = sprites[0];
smallGame.setRasterQuality(100);
flush();
assert.equal(smallInfo.scale, 1);
assert.ok(sprites[0].width < initialWidth);
assert.equal(sprites[0], firstSprite);
assert.equal(JSON.stringify(reportedGroups), oldGroups);
assert.deepEqual(smallBase.ctx.transform, oldCamera);
smallGame.setRasterQuality(300);
flush();
assert.ok(smallInfo.pixels <= 24_000_000);
const autoScale = smallInfo.scale;
smallGame.setRasterTarget(64);
flush();
assert.ok(smallInfo.scale < autoScale);
smallGame.setRasterTarget(256);
flush();
assert.equal(smallInfo.scale, autoScale);
assert.equal(sprites[0], firstSprite);
smallGame.setRasterBudget(48);
flush();
assert.ok(smallInfo.scale > autoScale && smallInfo.pixels <= 48_000_000);
smallGame.setRasterBudget(12);
flush();
assert.ok(smallInfo.pixels <= 12_000_000);
smallGame.setRasterBudget(0);
flush();
assert.equal(smallInfo.scale, autoScale);
assert.equal(JSON.stringify(reportedGroups), oldGroups);
assert.deepEqual(smallBase.ctx.transform, oldCamera);
assert.equal(sprites.length, 972);
smallGame.destroy();
assert.ok(sprites.every((s) => !s.width && !s.height));
console.log(
  "Small image supersampling and live quality changes preserve camera and groups",
);

// The reported case: 300 pieces, a 1448x1086 image, phone overview.
// An untouched field needs a single cached draw on subsequent camera frames.
sprites.length = 0;
globalThis.devicePixelRatio = 2;
globalThis.document = {
  createElement: () => {
    const canvas = new Canvas();
    canvas.drawCalls = [];
    canvas.ctx.drawImage = (...args) => canvas.drawCalls.push(args);
    sprites.push(canvas);
    return canvas;
  },
};
const overviewBase = new Canvas(),
  overviewTop = new Canvas();
overviewBase.cssWidth = overviewTop.cssWidth = 390;
overviewBase.cssHeight = overviewTop.cssHeight = 700;
let overviewDraws = [],
  overviewGroups;
overviewBase.ctx.clearRect = () => {
  overviewDraws = [];
};
overviewBase.ctx.drawImage = (...args) => overviewDraws.push(args);
const originalOverviewRandom = Math.random;
let randomState = 123;
Math.random = () => {
  randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
  return randomState / 2 ** 32;
};
const overviewGame = game(
  overviewBase,
  overviewTop,
  { width: 1448, height: 1086 },
  20,
  15,
  123,
  undefined,
  (groups) => {
    overviewGroups = groups;
  },
  false,
  undefined,
  4,
  {
    touchTolerance: 0,
    mouseTolerance: 0,
    snapTolerance: 0,
    overlapEffect: "shadow",
  },
);
Math.random = originalOverviewRandom;
flush();
assert.equal(sprites.length, 300, "no extra canvas in the initial paint");
overviewGame.zoom(0.01);
flush();
assert.equal(sprites.length, 301, "one bounded composition canvas");
const combined = sprites[300];
assert.ok(combined.width * combined.height <= 2_500_000);
assert.ok(combined.drawCalls.length <= 32, "no synchronous full composition");
assert.ok(
  overviewDraws.every(([sprite]) => sprite !== combined),
  "no partial cache displayed",
);
function finishComposition(canvas, total) {
  for (let i = 0; i < 1000 && canvas.drawCalls.length < total; i++) {
    const before = canvas.drawCalls.length;
    flush();
    assert.ok(
      canvas.drawCalls.length - before <= 32,
      "bounded composition batch",
    );
  }
  assert.equal(canvas.drawCalls.length, total);
}
finishComposition(combined, 300);
overviewGame.zoom(1.025);
flush();
assert.equal(overviewDraws.length, 1);
assert.equal(overviewDraws[0][0], combined);
const [, , , worldWidth, worldHeight] = overviewDraws[0];
for (let i = 0; i < 5; i++) {
  overviewGame.zoom(1.025);
  flush();
  assert.equal(overviewDraws.length, 1, "one draw per camera frame");
  assert.equal(overviewDraws[0][0], combined);
  assert.equal(
    combined.drawCalls.length,
    300,
    "no sprite recomposition during zoom",
  );
}
// Panning also reuses the buffer.
overviewTop.onpointerdown(e(90, 150, 300, "mouse", 1));
overviewTop.onpointermove(e(90, 160, 310, "mouse", 1));
flush();
assert.equal(overviewDraws.length, 1);
assert.equal(combined.drawCalls.length, 300);
overviewTop.onpointerup(e(90, 160, 310, "mouse", 1));
// At medium zoom with many visible pieces, both zooming and panning use
// a cropped cached preview, then restore sharp sprites after navigation.
const nativeScale = Math.min(
  combined.width / worldWidth,
  combined.height / worldHeight,
);
const mediumScale = nativeScale * 1.15;
overviewGame.zoom(mediumScale / overviewBase.ctx.transform.scale);
flush();
assert.equal(overviewDraws.length, 1, "medium zoom remains cached");
assert.equal(overviewDraws[0][0], combined);
assert.equal(overviewDraws[0].length, 9, "enlarged preview crops to viewport");
await new Promise((resolve) => setTimeout(resolve, 165));
flush();
assert.ok(overviewDraws.length >= 64, "full detail restored after zoom");
assert.ok(overviewDraws.every(([sprite]) => sprite !== combined));
overviewTop.onpointerdown(e(92, 150, 300, "mouse", 1));
overviewTop.onpointermove(e(92, 155, 305, "mouse", 1));
flush();
assert.equal(overviewDraws.length, 1, "medium pan remains cached");
assert.equal(overviewDraws[0][0], combined);
overviewTop.onpointerup(e(92, 155, 305, "mouse", 1));
await new Promise((resolve) => setTimeout(resolve, 165));
flush();
assert.ok(overviewDraws.length >= 64, "full detail restored after pan");
overviewGame.zoom(0.01);
flush();
assert.equal(overviewDraws.length, 1, "zooming out reuses the same cache");
assert.equal(combined.drawCalls.length, 300);
// A piece move renders the normal scene, then a later camera gesture
// builds a fresh composition; it must never leave the old piece behind.
overviewGame.zoom(0.01);
flush();
const piece = overviewGroups[0];
const center = screen(
  overviewBase.ctx.transform,
  piece.x + (((piece.ids[0] % 20) + 0.5) * 1448) / 20,
  piece.y + ((Math.floor(piece.ids[0] / 20) + 0.5) * 1086) / 15,
);
const beforePinch = overviewGroups.map(({ x, y }) => ({ x, y }));
overviewTop.onpointerdown(e(93, center.x / 2, center.y / 2));
flush();
assert.ok(overviewDraws.every(([sprite]) => sprite !== combined));
overviewTop.onpointerdown(e(94, center.x / 2 + 60, center.y / 2 + 30));
overviewTop.onpointermove(e(94, center.x / 2 + 85, center.y / 2 + 30));
flush();
assert.equal(
  overviewDraws.length,
  1,
  "touch pinch starting on a tile keeps cache",
);
assert.equal(overviewDraws[0][0], combined);
assert.equal(combined.drawCalls.length, 300);
assert.deepEqual(
  overviewGroups.map(({ x, y }) => ({ x, y })),
  beforePinch,
);
overviewTop.onpointerup(e(94, center.x / 2 + 85, center.y / 2 + 30));
overviewTop.onpointerup(e(93, center.x / 2, center.y / 2));
overviewGame.zoom(0.01);
flush();
const dragCenter = screen(
  overviewBase.ctx.transform,
  piece.x + (((piece.ids[0] % 20) + 0.5) * 1448) / 20,
  piece.y + ((Math.floor(piece.ids[0] / 20) + 0.5) * 1086) / 15,
);
const oldPosition = { x: piece.x, y: piece.y };
overviewTop.onpointerdown(e(91, dragCenter.x / 2, dragCenter.y / 2));
overviewTop.onpointermove(e(91, dragCenter.x / 2 + 5, dragCenter.y / 2 + 5));
flush();
assert.ok(
  overviewDraws.every(([sprite]) => sprite !== combined),
  "drag uses current individual sprites",
);
overviewTop.onpointerup(e(91, dragCenter.x / 2 + 5, dragCenter.y / 2 + 5));
flush();
assert.notDeepEqual({ x: piece.x, y: piece.y }, oldPosition);
finishComposition(combined, 600);
overviewGame.zoom(1.025);
flush();
assert.equal(overviewDraws.length, 1);
assert.equal(overviewDraws[0][0], combined);
assert.equal(
  combined.drawCalls.length,
  600,
  "new position is recomposited once",
);
overviewGame.setEdgesOnly(true);
flush();
finishComposition(combined, 666);
overviewGame.zoom(0.01);
flush();
assert.equal(overviewDraws.length, 1);
assert.equal(
  combined.drawCalls.length,
  666,
  "only the 66 edge pieces enter the filtered composition",
);
overviewGame.setEdgesOnly(false);
overviewGame.setRasterQuality(100);
flush();
overviewGame.zoom(0.01);
flush();
const rebuilt = sprites.at(-1);
assert.notEqual(rebuilt, combined);
finishComposition(rebuilt, 300);
overviewGame.zoom(1.025);
flush();
assert.equal(overviewDraws.length, 1);
assert.equal(
  combined.width,
  0,
  "old composition released before raster rebuild",
);
assert.equal(overviewDraws[0][0], rebuilt);
assert.equal(
  rebuilt.drawCalls.length,
  300,
  "texture changes rebuild the composition",
);
overviewGame.zoom(20);
flush();
assert.ok(
  overviewDraws.every(([sprite]) => sprite !== rebuilt),
  "close zoom with few visible pieces uses detailed sprites",
);
// Existing overlaps are not new drops and do not add work to the overview.
const [lower, upper] = overviewGroups;
const tileWidth = 1448 / 20,
  tileHeight = 1086 / 15;
upper.x = lower.x + ((lower.ids[0] % 20) - (upper.ids[0] % 20)) * tileWidth;
upper.y =
  lower.y +
  (Math.floor(lower.ids[0] / 20) - Math.floor(upper.ids[0] / 20)) * tileHeight;
const previousDraws = rebuilt.drawCalls.length;
overviewGame.setBackground("#aabbcc");
overviewGame.zoom(0.01);
flush();
finishComposition(rebuilt, previousDraws + 300);
overviewGame.zoom(1.025);
flush();
assert.equal(
  overviewDraws.length,
  1,
  "the camera can use the overview when nothing was dropped",
);
assert.equal(overviewDraws[0][0], rebuilt);
const stackCenter = screen(
  overviewBase.ctx.transform,
  upper.x + ((upper.ids[0] % 20) + 0.5) * tileWidth,
  upper.y + (Math.floor(upper.ids[0] / 20) + 0.5) * tileHeight,
);
overviewTop.onpointerdown(e(95, stackCenter.x / 2, stackCenter.y / 2, "mouse"));
overviewTop.onpointerup(e(95, stackCenter.x / 2, stackCenter.y / 2, "mouse"));
const dropFrame = performance.now();
flush(dropFrame);
flush(dropFrame + 200);
finishComposition(rebuilt, previousDraws + 601);
const readsAfterDrop = coverageReads;
assert.ok(
  readsAfterDrop > 0,
  "the overlapping drop checks silhouette coverage",
);
overviewGame.zoom(0.95);
flush();
assert.equal(coverageReads, readsAfterDrop, "camera changes reuse coverage");
assert.equal(overviewDraws.length, 1, "sharp overview includes dropped shadow");
assert.equal(overviewDraws[0][0], rebuilt);
const [, , , overviewWidth, overviewHeight] = overviewDraws[0];
const overlapNativeScale = Math.min(
  rebuilt.width / overviewWidth,
  rebuilt.height / overviewHeight,
);
const selectedCenter = screen(
  overviewBase.ctx.transform,
  upper.x + ((upper.ids[0] % 20) + 0.5) * tileWidth,
  upper.y + (Math.floor(upper.ids[0] / 20) + 0.5) * tileHeight,
);
overviewGame.zoom(
  (overlapNativeScale * 1.15) / overviewBase.ctx.transform.scale,
  selectedCenter.x,
  selectedCenter.y,
);
flush();
assert.equal(
  overviewDraws.length,
  1,
  "overlap does not disable medium zoom preview",
);
assert.equal(overviewDraws[0][0], rebuilt);
assert.equal(overviewDraws[0].length, 9);
await new Promise((resolve) => setTimeout(resolve, 165));
flush();
assert.ok(
  overviewDraws.length >= 64,
  "camera idle restores detailed rendering",
);
overviewGame.destroy();
assert.ok(sprites.every((canvas) => canvas.width === 0 && canvas.height === 0));
globalThis.devicePixelRatio = 1;
console.log(
  "300-piece phone overview: batched preparation, medium zoom and pan previews, sharp idle rendering, drag, filter, raster and cleanup passed",
);

// Pocket resources belong to the same groups and cached sprites as the board.
const pBase = new Canvas(),
  pTop = new Canvas(),
  tray = new Canvas();
tray.cssWidth = 320;
tray.cssHeight = 86;
tray.dataset = {};
tray.getBoundingClientRect = () => ({
  width: tray.cssWidth,
  height: tray.cssHeight,
  left: 10,
  top: 700,
});
let savedPocket, shownPocket;
let boardDraws = 0,
  trayDraws = 0,
  overlayClears = 0;
pBase.ctx.drawImage = () => boardDraws++;
pTop.ctx.clearRect = () => overlayClears++;
let trayPositions = [];
let traySprites = new Map();
let trayWidth;
tray.ctx.clearRect = () => {
  trayPositions = [];
  traySprites = new Map();
};
tray.ctx.drawImage = (_sprite, x, _y, width) => {
  trayWidth = width;
  trayDraws++;
  trayPositions.push(x);
  traySprites.set(_sprite, { x, y: _y, width });
};
// Fake a simple rectangular piece contour in local tile coordinates.
tray.ctx.isPointInPath = (_path, x, y) =>
  x >= 0 && x <= 200 && y >= 0 && y <= 400 / 3;
tray.ctx.isPointInStroke = function (_path, x, y) {
  return (
    Math.hypot(Math.max(0, -x, x - 200), Math.max(0, -y, y - 400 / 3)) <=
    this.lineWidth / 2
  );
};
const savedRandom = Math.random;
Math.random = () => 0;
const pocketGame = game(
  pBase,
  pTop,
  { width: 600, height: 400 },
  3,
  3,
  123,
  undefined,
  (groups, _complete, _filtered, count) => {
    savedPocket = groups;
    shownPocket = count;
  },
  false,
  undefined,
  4,
  {
    pocket: tray,
    pocketEnabled: true,
    pocketSize: 60,
    touchTolerance: 0,
    mouseTolerance: 0,
  },
);
Math.random = savedRandom;
flush();
assert.equal(shownPocket, 9);
assert.notDeepEqual(
  savedPocket.map((g) => g.ids[0]),
  [0, 1, 2, 3, 4, 5, 6, 7, 8],
  "new pocket must not follow solved image order",
);
assert.equal(savedPocket.filter((g) => g.inPocket).length, 9);
assert.equal(boardDraws, 0, "pocket pieces are not rendered on field");
assert.ok(trayDraws <= 5, "only visible pocket slots rendered");
equal(trayWidth, 84 * 0.99); // Keep the gesture fixture near its original scale.
const inner = savedPocket.find((g) => g.ids[0] === 4);
inner.inPocket = false;
inner.x = inner.y = 0;
const drawsBeforeFilter = boardDraws;
pocketGame.setEdgesOnly(true);
flush();
assert.equal(shownPocket, 8);
assert.ok(
  boardDraws > drawsBeforeFilter,
  "interior piece on board remains visible while pocket is filtered",
);
inner.inPocket = true;
pocketGame.setEdgesOnly(false);
flush();
assert.equal(shownPocket, 9);
const dispatch = (canvas, event, id, x, y, pointerType = "touch", timeStamp) =>
  canvas["onpointer" + event]({
    pointerId: id,
    button: 0,
    pointerType,
    timeStamp,
    clientX: x,
    clientY: y,
    preventDefault() {},
  });
// A mouse or touch fling continues only after a parallel swipe, with no board redraw.
function flingTest(vertical, pointerType = "touch", pause = 0) {
  tray.onkeydown({ key: "Home", preventDefault() {} });
  flush();
  const t = performance.now();
  const x = vertical ? 56 : 230,
    y = vertical ? 850 : 743;
  dispatch(tray, "down", 50, x, y, pointerType, t);
  dispatch(
    tray,
    "move",
    50,
    x - (vertical ? 0 : 25),
    y - (vertical ? 25 : 0),
    pointerType,
    t + 25,
  );
  dispatch(
    tray,
    "move",
    50,
    x - (vertical ? 0 : 50),
    y - (vertical ? 50 : 0),
    pointerType,
    t + 50,
  );
  flush();
  const sprite = [...traySprites.keys()][1];
  const axis = vertical ? "y" : "x";
  const before = traySprites.get(sprite)[axis];
  dispatch(
    tray,
    "up",
    50,
    x - (vertical ? 0 : 50),
    y - (vertical ? 50 : 0),
    pointerType,
    t + 50 + pause,
  );
  const started = performance.now();
  const boardBefore = boardDraws;
  const overlayBefore = overlayClears;
  flush(started + 16);
  const after = traySprites.get(sprite)[axis];
  if (!pause) {
    assert.ok(
      after < before,
      pointerType + " continues scrolling after release",
    );
    assert.equal(boardDraws, boardBefore, "fling does not redraw the board");
    assert.equal(
      overlayClears,
      overlayBefore,
      "fling does not clear an empty board overlay",
    );
    // Interruption must preserve the painted position and cancel motion.
    dispatch(
      tray,
      "down",
      51,
      vertical ? 56 : 150,
      vertical ? 810 : 743,
      pointerType,
      t + 70,
    );
    flush(started + 40);
    equal(traySprites.get(sprite)[axis], after);
    dispatch(
      tray,
      "up",
      51,
      vertical ? 56 : 150,
      vertical ? 810 : 743,
      pointerType,
      t + 90,
    );
    flush(started + 70);
    equal(traySprites.get(sprite)[axis], after);
  } else equal(after, before);
}
flingTest(false);
flingTest(false, "mouse");
flingTest(false, "touch", 120);
flingTest(false, "mouse", 120);
// Coasting toward the end clamps precisely and leaves no running frame.
tray.onkeydown({ key: "End", preventDefault() {} });
flush();
const endPositions = [...trayPositions];
tray.onwheel({ deltaMode: 0, deltaX: -45, deltaY: 0, preventDefault() {} });
flush();
const edgeTime = performance.now();
dispatch(tray, "down", 52, 200, 743, "touch", edgeTime);
dispatch(tray, "move", 52, 180, 743, "touch", edgeTime + 20);
dispatch(tray, "up", 52, 180, 743, "touch", edgeTime + 20);
flush(performance.now() + 100);
assert.deepEqual(
  trayPositions,
  endPositions,
  "fling stops at the list boundary",
);
assert.equal(
  frames.size,
  0,
  "no animation frames remain after reaching the boundary",
);
tray.dataset.position = "right";
tray.cssWidth = 180;
tray.cssHeight = 220;
pocketGame.setPocketSize(60);
flingTest(true);
flingTest(true, "mouse");
flingTest(true, "mouse", 120);
tray.dataset.position = "bottom";
tray.cssWidth = 320;
tray.cssHeight = 86;
pocketGame.setPocketSize(60);
tray.onkeydown({ key: "Home", preventDefault() {} });
flush();
assert.equal(shownPocket, 9);
console.log(
  "Horizontal and vertical mouse/touch flings, interruption and held release passed",
);

// Pure horizontal swipe scrolls the strip without moving any groups.
dispatch(tray, "down", 10, 230, 743);
dispatch(tray, "move", 10, 100, 743);
dispatch(tray, "up", 10, 100, 743);
flush();
assert.equal(shownPocket, 9);
let keyboardScroll = false;
tray.onkeydown({
  key: "Home",
  preventDefault() {
    keyboardScroll = true;
  },
});
assert.ok(keyboardScroll, "pocket supports keyboard scrolling without buttons");
flush();
const first = savedPocket[0],
  previousPocketPosition = { x: first.x, y: first.y };
const beforeCancelSlots = [...traySprites.entries()];
dispatch(tray, "down", 11, 56, 743);
dispatch(tray, "move", 11, 56, 640);
flush(performance.now() + 500);
assert.ok(!traySprites.has(beforeCancelSlots[0][0]));
dispatch(tray, "cancel", 11, 56, 640);
flush();
assert.deepEqual(
  [...traySprites.entries()],
  beforeCancelSlots,
  "cancel restores the original pocket slots",
);
assert.equal(shownPocket, 9);
equal(first.x, previousPocketPosition.x);
equal(first.y, previousPocketPosition.y);
// Starting on a real piece and moving horizontally scrolls, not drags.
const initialTrayPositions = [...trayPositions];
dispatch(tray, "down", 20, 56, 743, "mouse");
dispatch(tray, "move", 20, 20, 743, "mouse");
flush();
assert.notDeepEqual(
  trayPositions,
  initialTrayPositions,
  "mouse scrolls the tray",
);
assert.deepEqual({ x: first.x, y: first.y }, previousPocketPosition);
dispatch(tray, "move", 20, 20, 640, "mouse");
assert.notDeepEqual({ x: first.x, y: first.y }, previousPocketPosition);
dispatch(tray, "cancel", 20, 20, 640, "mouse");
flush();
assert.equal(shownPocket, 9);
equal(first.x, previousPocketPosition.x);
equal(first.y, previousPocketPosition.y);
tray.onkeydown({ key: "Home", preventDefault() {} });
flush();
// The unpainted part of a slot is not a mouse hit, even when dragged out.
dispatch(tray, "down", 21, 11, 701, "mouse");
dispatch(tray, "move", 21, 11, 640, "mouse");
dispatch(tray, "up", 21, 11, 640, "mouse");
flush();
assert.equal(shownPocket, 9);
assert.deepEqual({ x: first.x, y: first.y }, previousPocketPosition);
// The same empty space can still be used to scroll.
dispatch(tray, "down", 22, 56, 701, "mouse");
dispatch(tray, "move", 22, 20, 701, "mouse");
dispatch(tray, "up", 22, 20, 701, "mouse");
flush();
assert.notDeepEqual(trayPositions, initialTrayPositions);
assert.equal(shownPocket, 9);
tray.onkeydown({ key: "Home", preventDefault() {} });
flush();
// A direct upward mouse gesture also grabs the piece.
dispatch(tray, "down", 23, 56, 743, "mouse");
dispatch(tray, "move", 23, 56, 640, "mouse");
assert.notDeepEqual({ x: first.x, y: first.y }, previousPocketPosition);
dispatch(tray, "cancel", 23, 56, 640, "mouse");
flush();
assert.equal(shownPocket, 9);
// A touch swipe can turn upward after starting horizontal scrolling.
// The neighbouring pieces slide immediately, while persisted membership
// stays unchanged until the released piece is actually committed.
dispatch(tray, "down", 12, 56, 743);
dispatch(tray, "move", 12, 20, 743);
flush();
equal(first.x, previousPocketPosition.x);
equal(first.y, previousPocketPosition.y);
const [liftedSprite, secondSprite] = [...traySprites.keys()];
const beforeShift = traySprites.get(secondSprite).x;
dispatch(tray, "move", 12, 20, 640);
assert.notDeepEqual({ x: first.x, y: first.y }, previousPocketPosition);
dispatch(tray, "move", 12, 140, 130);
const animationStart = performance.now();
flush(animationStart + 20);
assert.ok(
  !traySprites.has(liftedSprite),
  "lifted piece no longer occupies a slot",
);
const early = traySprites.get(secondSprite).x;
assert.ok(early < beforeShift, "piece starts sliding before pointer-up");
assert.equal(shownPocket, 9);
assert.ok(first.inPocket, "membership remains unchanged during the gesture");
dispatch(tray, "up", 12, 140, 130);
flush(animationStart + 40);
const middle = traySprites.get(secondSprite).x;
assert.ok(middle < early, "release does not restart the slide");
assert.equal(shownPocket, 8);
assert.ok(!first.inPocket);
assert.equal(first.ids.length, 1, "cannot connect to pieces stored in pocket");
// The shifted piece is still nearer to its previous cell than its target
// cell. A mouse press at the painted center must pick the same group.
const movingGroup = savedPocket[0];
const movingBefore = { x: movingGroup.x, y: movingGroup.y };
const movingCenter = traySprites.get(secondSprite);
const movingX = 10 + movingCenter.x + movingCenter.width / 2;
dispatch(tray, "down", 24, movingX, 743, "mouse");
dispatch(tray, "move", 24, movingX, 640, "mouse");
assert.notDeepEqual(
  { x: movingGroup.x, y: movingGroup.y },
  movingBefore,
  "hit follows the animated piece",
);
dispatch(tray, "cancel", 24, movingX, 640, "mouse");
assert.deepEqual({ x: movingGroup.x, y: movingGroup.y }, movingBefore);
flush(animationStart + 500);
const settled = traySprites.get(secondSprite).x;
assert.ok(settled < middle, "piece settles instead of jumping to destination");
assert.equal(shownPocket, 8);
const cam = pBase.ctx.transform;
const centerOfFirst = screen(
  cam,
  first.x + (first.ids[0] % 3) * 200 + 100,
  first.y + (Math.floor(first.ids[0] / 3) * 400) / 3 + 400 / 6,
);
// Return the same single piece to the pocket, preserving its last board position.
const onBoardPosition = { x: first.x, y: first.y };
dispatch(pTop, "down", 13, centerOfFirst.x + 10, centerOfFirst.y + 50);
const pocketBeforeReturn = savedPocket.filter((g) => g.inPocket);
dispatch(pTop, "move", 13, 250, 820);
assert.equal(
  tray.dataset.dropActive,
  "true",
  "bottom pocket stays active beyond its outer edge",
);
dispatch(pTop, "up", 13, 250, 820);
flush();
assert.equal(shownPocket, 9);
assert.ok(first.inPocket);
const pocketAfterReturn = savedPocket.filter((g) => g.inPocket);
assert.ok(
  pocketAfterReturn.indexOf(first) >= 2,
  "returned piece lands near the drop point, not at the start",
);
assert.deepEqual(
  pocketAfterReturn.filter((g) => g !== first),
  pocketBeforeReturn,
  "other pieces retain their order",
);
equal(first.x, onBoardPosition.x);
equal(first.y, onBoardPosition.y);
// Repeat the outward overshoot in a right-side pocket.
const bottomRect = tray.getBoundingClientRect;
tray.dataset.position = "right";
tray.cssWidth = 180;
tray.cssHeight = 600;
tray.getBoundingClientRect = () => ({
  width: tray.cssWidth,
  height: tray.cssHeight,
  left: 910,
  top: 50,
});
pocketGame.setPocketSize(60);
tray.onkeydown({ key: "Home", preventDefault() {} });
flush();
const rightPiece = savedPocket[0];
dispatch(tray, "down", 53, 955, 90);
dispatch(tray, "move", 53, 400, 340);
flush(performance.now() + 500);
const settledTray = [...traySprites.entries()];
const drawsAfterEarlyReflow = trayDraws;
dispatch(tray, "up", 53, 400, 340);
flush();
assert.deepEqual(
  [...traySprites.entries()],
  settledTray,
  "right pocket reflows before release",
);
assert.equal(
  trayDraws,
  drawsAfterEarlyReflow,
  "settled pocket does not repaint on drop",
);
assert.equal(shownPocket, 8);
assert.ok(!rightPiece.inPocket);
const rightCenter = screen(
  pBase.ctx.transform,
  rightPiece.x + (rightPiece.ids[0] % 3) * 200 + 100,
  rightPiece.y + (Math.floor(rightPiece.ids[0] / 3) * 400) / 3 + 400 / 6,
);
dispatch(pTop, "down", 54, rightCenter.x + 10, rightCenter.y + 50);
dispatch(pTop, "move", 54, 1180, 400);
assert.equal(
  tray.dataset.dropActive,
  "true",
  "right pocket stays active beyond its outer edge",
);
dispatch(pTop, "up", 54, 1180, 400);
flush();
assert.equal(shownPocket, 9);
assert.ok(rightPiece.inPocket);
// The right pocket now fits all nine pieces. Parallel mouse drag must
// immediately lift a tile, not wait for the pointer to cross the board edge.
flush(performance.now() + 500);
const rightSprite = [...traySprites.keys()][0];
dispatch(tray, "down", 55, 955, 90, "mouse");
dispatch(tray, "move", 55, 955, 145, "mouse");
flush(performance.now() + 500);
assert.ok(
  !traySprites.has(rightSprite),
  "vertical drag lifts in a non-scrollable side pocket",
);
dispatch(tray, "cancel", 55, 955, 145, "mouse");
flush();
assert.ok(traySprites.has(rightSprite));
assert.equal(shownPocket, 9);
tray.dataset.position = "bottom";
tray.cssWidth = 320;
tray.cssHeight = 86;
tray.getBoundingClientRect = bottomRect;
pocketGame.setPocketSize(60);
flush();
console.log(
  "Bottom and right pocket outward overshoot returns the piece to the pocket",
);

// Widen the lower pocket until every piece fits. Both mouse and touch
// must lift the piece during a horizontal gesture, even inside the pocket.
tray.cssWidth = 1100;
pocketGame.setPocketSize(60);
tray.onkeydown({ key: "Home", preventDefault() {} });
flush();
for (const pointerType of ["mouse", "touch"]) {
  const sprite = [...traySprites.keys()][0];
  dispatch(tray, "down", 56, 56, 743, pointerType);
  dispatch(tray, "move", 56, 130, 743, pointerType);
  flush(performance.now() + 500);
  assert.ok(
    !traySprites.has(sprite),
    pointerType + " lifts in a non-scrollable bottom pocket",
  );
  dispatch(tray, "cancel", 56, 130, 743, pointerType);
  flush();
  assert.ok(traySprites.has(sprite));
  assert.equal(shownPocket, 9);
}
// An empty part of the pocket still must not pick up a piece.
const allSlots = [...traySprites.entries()];
dispatch(tray, "down", 57, 1050, 743, "mouse");
dispatch(tray, "move", 57, 1000, 743, "mouse");
dispatch(tray, "up", 57, 1000, 743, "mouse");
flush();
assert.deepEqual([...traySprites.entries()], allSlots);
console.log("Non-scrollable bottom and side pockets allow parallel dragging");
tray.cssWidth = 320;
pocketGame.setPocketSize(60);
flush();

pocketGame.setPocketEnabled(false);
flush();
assert.equal(shownPocket, 0);
assert.ok(
  savedPocket.every((g) => !g.inPocket),
  "disable returns all pieces to board",
);
pocketGame.setPocketEnabled(true);
pocketGame.collectPocket();
flush();
assert.equal(shownPocket, 9);
pocketGame.destroy();
console.log(
  "Pocket scrolling, precise mouse hits, mouse and touch swipe-to-drag, filter, cancellation, toggle and restoration passed",
);

// Saved pockets reopen with the same membership; joined/anchored groups
// are never collected, even if an old or malformed save marks them stored.
const restoredGroups = structuredClone(savedPocket);
const locked = restoredGroups.find((g) => g.ids[0] === 0);
locked.locked = true;
locked.x = locked.y = 0;
const merged = restoredGroups.find((g) => g.ids[0] === 1);
const other = restoredGroups.find((g) => g.ids[0] === 2);
merged.ids.push(...other.ids);
restoredGroups.splice(restoredGroups.indexOf(other), 1);
const restoredBoard = game(
  new Canvas(),
  new Canvas(),
  { width: 600, height: 400 },
  3,
  3,
  123,
  restoredGroups,
  (groups, _complete, _filtered, count) => {
    savedPocket = groups;
    shownPocket = count;
  },
  false,
  undefined,
  4,
  { pocket: tray, pocketEnabled: true },
);
flush();
assert.equal(shownPocket, 6);
assert.ok(!locked.inPocket);
assert.ok(!merged.inPocket);
restoredBoard.collectPocket();
flush();
assert.equal(shownPocket, 6);
restoredBoard.destroy();
console.log(
  "Restored pocket membership, locked pieces and joined groups passed",
);

// Reopening a party restores by piece identity, even after thumbnail size
// and layout changes. Scrolling publishes metadata without a full report.
const anchorGroups = Array.from({ length: 100 }, (_, i) => ({
  ids: [(i + 70) % 100],
  x: 0,
  y: 0,
  locked: false,
  inPocket: true,
}));
function anchorTray(vertical, width, height) {
  const canvas = new Canvas();
  canvas.dataset = { position: vertical ? "right" : "bottom" };
  canvas.cssWidth = width;
  canvas.cssHeight = height;
  return canvas;
}
const oldTray = anchorTray(false, 350, 90);
let anchorReports = 0;
const anchorChanges = [];
const anchorGame = game(
  new Canvas(),
  new Canvas(),
  { width: 1000, height: 1000 },
  10,
  10,
  123,
  structuredClone(anchorGroups),
  () => anchorReports++,
  false,
  undefined,
  4,
  {
    pocket: oldTray,
    pocketEnabled: true,
    onPocketAnchorChange: (anchor) => anchorChanges.push(anchor),
  },
);
flush();
assert.equal(anchorGame.getPocketAnchor(), 70);
for (let i = 0; i < 30; i++)
  oldTray.onkeydown({ key: "ArrowRight", preventDefault() {} });
assert.equal(
  anchorGame.getPocketAnchor(),
  0,
  "ID zero is valid, including before the next paint",
);
flush();
assert.equal(anchorChanges.at(-1), 0);
assert.equal(anchorReports, 1, "scrolling does not report or save the groups");
// A second pocket finger cancels a held piece, and the remaining finger
// after the zoom cannot accidentally drop or select anything.
const beforePinchAnchor = anchorGame.getPocketAnchor();
const beforePinchReports = anchorReports;
oldTray.onpointerdown(e(90, 50, 30));
oldTray.onpointermove(e(90, 50, 0));
oldTray.onpointerdown(e(91, 150, 0));
oldTray.onpointermove(e(91, 220, 0));
flush();
assert.equal(anchorGame.getPocketZoom(), 1.7);
assert.equal(anchorGame.getPocketAnchor(), beforePinchAnchor);
oldTray.onpointerup(e(91, 220, 0));
oldTray.onpointermove(e(90, 50, -150));
oldTray.onpointerup(e(90, 50, -150));
flush();
assert.equal(anchorReports, beforePinchReports);
assert.equal(oldTray.captures.size, 0);
assert.equal(anchorGame.getPocketZoom(), 1.7);
anchorGame.destroy();

function reopenAnchor(anchor, vertical, width, height, size) {
  const tray = anchorTray(vertical, width, height);
  const reopened = game(
    new Canvas(),
    new Canvas(),
    { width: 1000, height: 1000 },
    10,
    10,
    123,
    structuredClone(anchorGroups),
    () => {},
    false,
    undefined,
    4,
    {
      pocket: tray,
      pocketEnabled: true,
      pocketAnchor: anchor,
      pocketSize: size,
    },
  );
  flush();
  const actual = reopened.getPocketAnchor();
  reopened.destroy();
  return actual;
}
assert.equal(reopenAnchor(0, false, 350, 110, 125), 0);
assert.equal(reopenAnchor(0, true, 80, 600, 125), 0);
const multiColumnAnchor = reopenAnchor(0, true, 310, 600, 125);
const actualIndex = anchorGroups.findIndex(
  (g) => g.ids[0] === multiColumnAnchor,
);
assert.ok(
  actualIndex <= 30 && actualIndex >= 27,
  "saved tile stays in first row of multi-column layout",
);
assert.equal(
  reopenAnchor(999, false, 350, 90, 100),
  70,
  "missing tile falls back to start",
);
assert.equal(
  reopenAnchor(undefined, false, 350, 90, 100),
  70,
  "older parties start at beginning",
);
console.log(
  "Pocket anchor by tile identity: scrolling, reopening, size, orientation and missing IDs passed",
);

// Disabled effects do not read coverage masks. The two texture layers fit
// the shared cache and do not get regenerated on every max-zoom frame.
{
  const originalDocument = globalThis.document;
  globalThis.devicePixelRatio = 2;
  const allocations = [];
  globalThis.document = {
    createElement() {
      const canvas = new Canvas();
      allocations.push(canvas);
      return canvas;
    },
  };
  const base = new Canvas(),
    top = new Canvas();
  base.cssWidth = top.cssWidth = base.cssHeight = top.cssHeight = 500;
  let draws = [];
  base.ctx.clearRect = () => {
    draws = [];
  };
  base.ctx.drawImage = (sprite, x, y, w, h) =>
    draws.push({ sprite, w, h, pixels: sprite.width * sprite.height });
  const groups = [
    {
      ids: Array.from({ length: 16 }, (_, i) => i).filter((i) => i !== 10),
      x: 0,
      y: 0,
      locked: true,
    },
    { ids: [10], x: -100, y: -100 },
  ];
  const instance = game(
    base,
    top,
    { width: 400, height: 400 },
    4,
    4,
    123,
    groups,
    () => {},
    false,
    undefined,
    4,
    {
      overlapEffect: "off",
      snapTolerance: 0,
      touchTolerance: 0,
      mouseTolerance: 0,
    },
  );
  flush();
  const reads = coverageReads;
  const point = screen(base.ctx.transform, 150, 150);
  top.onpointerdown(e(1, point.x / 2, point.y / 2, "mouse"));
  top.onpointerup(e(1, point.x / 2, point.y / 2, "mouse"));
  flush();
  assert.equal(coverageReads, reads, "disabled effects skip coverage");
  instance.setOverlapEffect("shadow");
  flush();
  assert.ok(coverageReads > reads, "enabled effects check coverage");
  instance.zoom(100, point.x, point.y);
  flush();
  await new Promise((resolve) => setTimeout(resolve, 165));
  flush();
  const effects = draws.filter((d) => d.w > 180);
  assert.equal(effects.length, 1);
  assert.ok(effects.reduce((sum, d) => sum + d.pixels, 0) <= 4_000_000);
  const before = allocations.length;
  instance.zoom(1, point.x, point.y);
  flush();
  assert.equal(
    allocations.length,
    before,
    "max zoom reuses the shadow texture",
  );
  instance.destroy();
  assert.ok(allocations.every((c) => c.width === 0 && c.height === 0));
  globalThis.document = originalDocument;
  globalThis.devicePixelRatio = 1;
}

// Sorting boxes: same pointer pipeline for mouse and touch, no geometry
// write until commit, and no loss of members when a box is removed.
{
  const base = new Canvas(),
    top = new Canvas();
  const pocket = new Canvas();
  pocket.cssHeight = 100;
  pocket.getBoundingClientRect = () => ({
    width: 900,
    height: 100,
    left: 10,
    top: 650,
  });
  const groups = [
    {
      ids: Array.from({ length: 16 }, (_, i) => i).filter(
        (i) => ![5, 6, 10, 15].includes(i),
      ),
      x: 0,
      y: 0,
      locked: true,
    },
    { ids: [5], x: -20, y: -20, locked: false },
    { ids: [6], x: -50, y: -20, locked: false },
    { ids: [10], x: 140, y: 50, locked: false },
    { ids: [15], x: 0, y: 0, locked: false },
  ];
  let snapshot,
    reports = 0;
  const board = game(
    base,
    top,
    { width: 800, height: 800 },
    4,
    4,
    123,
    groups,
    (groups, _f, _e, _p, _w, _a, boxes) => {
      snapshot = structuredClone({ groups, boxes });
      reports++;
    },
    false,
    undefined,
    4,
    { pocket, pocketEnabled: true, overlapEffect: "off" },
  );
  flush();
  const c = base.ctx.transform;
  const world = (x, y) => ({
    x: ((x * c.scale + c.x) * 900) / base.width,
    y: ((y * c.scale + c.y) * 600) / base.height,
  });
  const pointer = (kind, x, y, type = "touch", id = 1) => {
    const p = world(x, y);
    top["onpointer" + kind](e(id, p.x, p.y, type));
  };
  const drag = (x, y, x2, y2, type = "touch") => {
    pointer("down", x, y, type);
    pointer("move", x2, y2, type);
    flush();
    pointer("up", x2, y2, type);
    flush();
  };
  board.toggleBoxMode();
  pointer("down", 215, 215);
  pointer("move", 525, 355);
  flush();
  assert.equal(reports, 1, "drawing preview does not save");
  pointer("up", 525, 355);
  flush();
  const box = snapshot.boxes[0];
  const id = box.id;
  assert.deepEqual(
    snapshot.groups.filter((g) => g.boxId === id).flatMap((g) => g.ids),
    [5, 6],
  );
  drag(box.x, box.y, box.x + 90, box.y + 80, "mouse");
  equal(snapshot.boxes[0].x, box.x + 90);
  equal(snapshot.groups.find((g) => g.ids[0] === 5).x, 70);
  const moved = snapshot.boxes[0];
  drag(
    moved.x + moved.width,
    moved.y + moved.height,
    moved.x + moved.width + 40,
    moved.y + moved.height + 40,
  );
  equal(snapshot.boxes[0].width, moved.width + 40);
  const before = structuredClone(snapshot);
  const r = snapshot.boxes[0];
  pointer("down", r.x, r.y);
  pointer("move", r.x + 40, r.y + 20);
  pointer("cancel", r.x + 40, r.y + 20);
  board.prepareForUpdate();
  flush();
  assert.deepEqual(snapshot, before, "cancel restores every member and box");
  board.collectPocket();
  assert.deepEqual(
    snapshot.groups
      .filter((g) => g.inPocket)
      .flatMap((g) => g.ids)
      .sort((a, b) => a - b),
    [10, 15],
  );
  assert(snapshot.groups.filter((g) => g.boxId === id).length === 2);
  drag(350, 360, 740, 420, "mouse");
  assert.equal(snapshot.groups.find((g) => g.ids[0] === 5).boxId, undefined);
  drag(740, 420, 350, 360);
  assert.equal(snapshot.groups.find((g) => g.ids[0] === 5).boxId, id);

  pointer("down", r.x, r.y);
  await new Promise((resolve) => setTimeout(resolve, 750));
  pointer("up", r.x, r.y);
  flush();
  assert.equal(snapshot.boxes.length, 1, "holding does not delete");
  const handle = world(r.x, r.y);
  top.onpointerdown(e(2, handle.x + 38, handle.y, "touch"));
  top.onpointerup(e(2, handle.x + 38, handle.y, "touch"));
  flush();
  assert.equal(snapshot.boxes.length, 0);
  assert(snapshot.groups.every((g) => !g.boxId));
  assert.equal(snapshot.groups.flatMap((g) => g.ids).length, 16);
  board.toggleBoxMode();
  pointer("down", 650, 600);
  pointer("up", 650, 600);
  flush();
  assert.equal(snapshot.boxes.length, 1);
  assert(snapshot.groups.every((g) => !g.boxId));
  board.destroy();
  console.log(
    "Sorting box touch/mouse gestures, cancellation, broom protection and hidden deletion passed",
  );
}

// Rotation is opt-in. Single clicks are immediate by default; the legacy
// double-tap gesture is selectable on both surfaces. A drag is not a tap.
{
  const base = new Canvas(),
    top = new Canvas(),
    pocket = new Canvas();
  pocket.cssHeight = 100;
  pocket.getBoundingClientRect = () => ({
    width: 900,
    height: 100,
    left: 10,
    top: 650,
  });
  const a = {
    ids: [0],
    x: 200,
    y: 120,
    angle: Math.PI / 6,
    locked: false,
    boxId: "sort",
  };
  const b = {
    ids: [1],
    x: 0,
    y: 0,
    angle: Math.PI / 5,
    locked: false,
    inPocket: true,
  };
  const other = { ids: [2, 3], x: -450, y: -450, locked: false };
  let snapshot;
  const created = [];
  const createElement = document.createElement;
  document.createElement = () => {
    const canvas = new Canvas();
    canvas.lighting = [];
    canvas.ctx.translate = (x, y) => canvas.lighting.push([x, y]);
    created.push(canvas);
    return canvas;
  };
  const picture = { width: 600, height: 400 };
  const board = game(
    base,
    top,
    picture,
    2,
    2,
    123,
    [a, b, other],
    (groups, _f, _e, _p, _w, _a, boxes) => {
      snapshot = structuredClone({ groups, boxes });
    },
    false,
    undefined,
    4,
    {
      rotation: true,
      pocket,
      pocketEnabled: true,
      boxes: [{ id: "sort", x: 100, y: 100, width: 450, height: 350 }],
    },
  );
  flush();
  const sprites = created.slice(0, 4);
  const initialLighting = sprites[0].lighting.slice();
  assert.ok(
    initialLighting[1][0] > initialLighting[1][1],
    "initial angle compensates the bevel",
  );
  const c = base.ctx.transform;
  const p = {
    x: a.x + 150 * Math.cos(a.angle) - 100 * Math.sin(a.angle),
    y: a.y + 150 * Math.sin(a.angle) + 100 * Math.cos(a.angle),
  };
  const q = screen(c, p.x, p.y);
  const event = (id, x, y, time, type = "mouse") => ({
    ...e(id, x, y, type),
    timeStamp: time,
  });
  const boardClick = (time) => {
    top.onpointerdown(event(1, q.x, q.y, time));
    top.onpointerup(event(1, q.x, q.y, time + 20));
  };
  boardClick(100);
  assert.equal(a.angle, Math.PI / 2, "one click rotates immediately");
  assert.equal(a.boxId, "sort");
  equal(a.x - 100, p.x);
  equal(a.y + 150, p.y);
  const flatDraws = [];
  top.ctx.drawImage = (source, ...args) =>
    flatDraws.push({ source, args, opacity: top.ctx.globalAlpha });
  const start = performance.now();
  flush(start + 20);
  assert.ok(
    flatDraws.some(({ source }) => source === picture),
    "motion draws the unlit source",
  );
  assert.ok(
    flatDraws.some(
      ({ source, opacity }) =>
        source === sprites[0] && opacity > 0 && opacity < 1,
    ),
    "old relief fades",
  );
  assert.equal(
    sprites[0].lighting.length,
    initialLighting.length,
    "do not repaint until old relief is transparent",
  );
  flatDraws.length = 0;
  flush(start + 80);
  assert.ok(
    flatDraws.some(({ source }) => source === picture),
    "flat phase remains",
  );
  assert.ok(
    !flatDraws.some(({ source }) => source === sprites[0]),
    "hide relief during repaint",
  );
  flatDraws.length = 0;
  flush(start + 140);
  assert.ok(
    flatDraws.some(
      ({ source, opacity }) =>
        source === sprites[0] && opacity > 0 && opacity < 1,
    ),
    "new relief fades in",
  );
  flush(start + 250);
  assert.equal(
    sprites[0].lighting.length,
    initialLighting.length * 2,
    "repaints the same bitmap once",
  );
  const after = sprites[0].lighting[initialLighting.length + 1];
  equal(after[0], -after[1]);
  assert.ok(after[0] > 0);
  assert.equal(
    sprites[2].lighting.length,
    initialLighting.length,
    "unturned pieces are unchanged",
  );
  // Mode switches apply immediately without changing the piece orientation.
  board.setRotationGesture("double");
  boardClick(400);
  assert.equal(a.angle, Math.PI / 2);
  boardClick(520);
  assert.equal(a.angle, Math.PI);
  board.setRotationGesture("single");
  boardClick(650);
  assert.equal(a.angle, (3 * Math.PI) / 2);
  boardClick(720);
  assert.equal(a.angle, 0, "rapid clicks rotate once each without waiting");
  assert.equal(a.boxId, "sort");
  top.onpointerdown(event(1, q.x, q.y, 750));
  top.onpointerup(event(1, q.x, q.y, 1100));
  assert.equal(a.angle, 0, "holding is not a rotation tap");

  const tinyGesture = (canvas, id, x, y, time, excursion, release = 0) => {
    canvas.onpointerdown(event(id, x, y, time, "touch"));
    if (excursion !== undefined) {
      canvas.onpointermove(event(id, x + excursion, y, time + 10, "touch"));
      canvas.onpointermove(event(id, x, y, time + 15, "touch"));
    }
    canvas.onpointerup(event(id, x + release, y, time + 20, "touch"));
  };
  tinyGesture(top, 1, q.x, q.y, 1110, 5);
  assert.equal(a.angle, 0, "a small movement and return is not a tap");
  tinyGesture(top, 1, q.x, q.y, 1140, undefined, 5);
  assert.equal(a.angle, 0, "a release outside rotation slop is not a tap");
  tinyGesture(top, 1, q.x, q.y, 1170, 2);
  assert.equal(a.angle, Math.PI / 2, "small finger jitter still permits a tap");
  tinyGesture(pocket, 2, 30, 650, 1200, 5);
  assert.equal(b.angle, Math.PI / 5, "small pocket movement does not rotate");
  tinyGesture(pocket, 2, 30, 650, 1230, undefined, 5);
  assert.equal(
    b.angle,
    Math.PI / 5,
    "pocket release beyond tap slop does not rotate",
  );
  const pocketClick = (time, type = "touch") => {
    pocket.onpointerdown(event(2, 30, 650, time, type));
    pocket.onpointerup(event(2, 30, 650, time + 20, type));
  };
  board.setRotationGesture("double");
  tinyGesture(pocket, 2, 30, 650, 1260, 5);
  pocketClick(1290);
  assert.equal(b.angle, Math.PI / 5);
  pocketClick(1350);
  assert.equal(b.angle, Math.PI / 2);
  board.setRotationGesture("single");
  tinyGesture(pocket, 2, 30, 650, 1420, 2);
  assert.equal(b.angle, Math.PI);
  pocketClick(1490, "mouse");
  assert.equal(b.angle, (3 * Math.PI) / 2);
  assert.ok(b.inPocket);
  flush();
  pocket.onpointerdown(event(2, 30, 650, 1600, "touch"));
  pocket.onpointermove(event(2, 30, 450, 1620, "touch"));
  pocket.onpointerup(event(2, 30, 450, 1640, "touch"));
  flush();
  assert.equal(b.angle, (3 * Math.PI) / 2);
  assert.ok(!b.inPocket);
  board.prepareForUpdate();
  assert.equal(
    snapshot.groups.find((g) => g.ids.includes(1)).angle,
    (3 * Math.PI) / 2,
  );
  board.destroy();
  document.createElement = createElement;
}
console.log(
  "Optional rotation: single and double tap, box member, touch/mouse pocket, pivot and persistence passed",
);

// Stopping an active pocket fling consumes the rotation tap, not the
// next deliberate tap. It must not be the first half of a double tap either.
for (const vertical of [false, true]) {
  for (const rotationGesture of ["single", "double"]) {
    const base = new Canvas(),
      top = new Canvas(),
      pocket = new Canvas();
    pocket.cssWidth = vertical ? 180 : 320;
    pocket.cssHeight = vertical ? 220 : 86;
    pocket.dataset.position = vertical ? "right" : "bottom";
    pocket.getBoundingClientRect = () => ({
      width: pocket.cssWidth,
      height: pocket.cssHeight,
      left: 10,
      top: 700,
    });
    const groups = Array.from({ length: 30 }, (_, id) => ({
      ids: [id],
      x: 0,
      y: 0,
      angle: Math.PI / 6,
      inPocket: true,
      locked: false,
    }));
    const board = game(
      base,
      top,
      { width: 600, height: 400 },
      6,
      5,
      123,
      groups,
      () => {},
      false,
      undefined,
      4,
      {
        rotation: true,
        rotationGesture,
        pocket,
        pocketEnabled: true,
        pocketSize: 60,
      },
    );
    flush();
    const angles = groups.map((group) => group.angle);
    const t = performance.now();
    const x = vertical ? 56 : 230,
      y = vertical ? 850 : 743;
    dispatch(pocket, "down", 50, x, y, "touch", t);
    dispatch(
      pocket,
      "move",
      50,
      x - (vertical ? 0 : 25),
      y - (vertical ? 25 : 0),
      "touch",
      t + 25,
    );
    dispatch(
      pocket,
      "move",
      50,
      x - (vertical ? 0 : 50),
      y - (vertical ? 50 : 0),
      "touch",
      t + 50,
    );
    flush();
    dispatch(
      pocket,
      "up",
      50,
      x - (vertical ? 0 : 50),
      y - (vertical ? 50 : 0),
      "touch",
      t + 50,
    );
    const started = performance.now();
    flush(started + 16);
    assert.ok(frames.size > 0, "fling is still running");
    const tap = (time) => {
      dispatch(
        pocket,
        "down",
        51,
        vertical ? 56 : 150,
        vertical ? 810 : 743,
        "touch",
        time,
      );
      dispatch(
        pocket,
        "up",
        51,
        vertical ? 56 : 150,
        vertical ? 810 : 743,
        "touch",
        time + 20,
      );
    };
    tap(t + 80);
    flush(started + 40);
    assert.deepEqual(
      groups.map((group) => group.angle),
      angles,
      "braking does not rotate",
    );
    assert.equal(frames.size, 0, "coasting stopped");
    tap(t + 150);
    if (rotationGesture === "double") {
      assert.deepEqual(
        groups.map((group) => group.angle),
        angles,
        "braking does not count toward a double tap",
      );
      tap(t + 230);
    }
    assert.equal(
      groups.filter((group) => group.angle === Math.PI / 2).length,
      1,
      "deliberate rotation works immediately after braking",
    );
    assert.ok(groups.every((group) => group.inPocket));
    board.destroy();
  }
}
console.log(
  "Stopping horizontal and vertical coasting does not rotate or start a double tap",
);

// An angular snap on release updates only the moved piece's existing raster.
// The stationary neighbour keeps both pose and world-space lighting.
{
  const base = new Canvas(),
    top = new Canvas();
  const angle = (5 * Math.PI) / 180;
  const c0 = Math.cos(angle),
    s0 = Math.sin(angle);
  const a = {
    ids: [0],
    angle,
    x: 300 - (200 * c0 - 100 * s0),
    y: 320 - (200 * s0 + 100 * c0),
    locked: false,
  };
  const b = { ids: [1], x: 100, y: 120, locked: false };
  const other = { ids: [2, 3, 4, 5], x: -350, y: -300, locked: false };
  const created = [];
  const createElement = document.createElement;
  document.createElement = () => {
    const canvas = new Canvas();
    canvas.lighting = [];
    canvas.ctx.translate = (x, y) => canvas.lighting.push([x, y]);
    created.push(canvas);
    return canvas;
  };
  const board = game(
    base,
    top,
    { width: 600, height: 400 },
    3,
    2,
    123,
    [other, b, a],
    () => {},
    false,
    undefined,
    4,
    { rotation: true, pocketEnabled: false },
  );
  flush();
  const sprites = created.slice(0, 6);
  const counts = sprites.map((sprite) => sprite.lighting.length);
  const c = base.ctx.transform;
  const point = () =>
    screen(c, a.x + 100 * c0 - 100 * s0, a.y + 100 * s0 + 100 * c0);
  const drag = (dy) => {
    const p = point();
    top.onpointerdown(e(1, p.x, p.y, "mouse"));
    top.onpointermove(e(1, p.x, p.y + dy * c.scale, "mouse"));
    top.onpointerup(e(1, p.x, p.y + dy * c.scale, "mouse"));
    flush();
  };
  board.setAngleTolerance(0);
  drag(-100);
  assert.deepEqual(a.ids, [0], "zero tolerance preserves exact angle matching");
  assert.equal(a.angle, angle);
  assert.equal(sprites[0].lighting.length, counts[0]);
  board.setAngleTolerance(7);
  drag(12);
  assert.deepEqual(a.ids, [0, 1]);
  assert.equal(a.angle ?? 0, 0);
  assert.equal(a.x, b.x);
  assert.equal(a.y, b.y);
  assert.equal(sprites[0].lighting.length, counts[0] * 2);
  assert.equal(sprites[1].lighting.length, counts[1]);
  board.destroy();
  document.createElement = createElement;
}
console.log(
  "Live angular tolerance, snapped pose and selective relief repaint passed",
);
