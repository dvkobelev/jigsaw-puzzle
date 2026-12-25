import assert from "node:assert/strict";
import { build } from "esbuild";

const bundled = await build({
  entryPoints: ["src/game.ts"],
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
}
class Canvas {
  width = 300;
  height = 150;
  cssWidth = 900;
  cssHeight = 600;
  captures = new Set();
  ctx = {
    canvas: this,
    transform: null,
    resetTransform() {},
    clearRect() {},
    setTransform(scale, _b, _c, _d, x, y) {
      this.transform = { scale, x, y };
    },
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    translate() {},
    scale() {},
    clip() {},
    fill() {},
    save() {},
    restore() {},
    isPointInPath() {
      return true;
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
function flush() {
  for (const [id, cb] of [...frames]) {
    frames.delete(id);
    cb(performance.now() + 1000);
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
let reports = 0;
const board = game(
  base,
  top,
  { width: 600, height: 400 },
  2,
  2,
  123,
  groups,
  () => reports++,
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
// A pointer cancellation must restore a dragged piece instead of snapping.
const f = screen(c, g.x + 150, g.y + 100);
send("down", 3, f.x, f.y);
send("move", 3, f.x + 16, f.y + 10);
assert.notEqual(g.x, saved.x);
send("cancel", 3, f.x + 16, f.y + 10);
equal(g.x, saved.x);
equal(g.y, saved.y);
assert.equal(reports, 1);
// Mouse dragging still works and commits on pointer-up.
send("down", 4, f.x, f.y, "mouse");
send("move", 4, f.x + 12, f.y + 6, "mouse");
send("up", 4, f.x + 12, f.y + 6, "mouse");
assert.notEqual(g.x, saved.x);
assert.equal(reports, 2);
board.destroy();
console.log(
  "Touch drag, pinch, post-pinch pan, cancellation, desktop resize and mouse drag passed",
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
