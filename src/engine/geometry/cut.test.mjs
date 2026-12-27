import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { normalize } from "../../../scripts/normalize-profiles.mjs";

const canonical = readFileSync(
  fileURLToPath(new URL("profiles-v4.svg", import.meta.url)),
  "utf8",
);
assert.equal(normalize(canonical), canonical, "Canonical asset must be stable");
const corelStyle =
  "<svg>" +
  ["narrow", "medium", "wide"]
    .map(
      (id) =>
        '<path id="' +
        id +
        '" d="M-10 5c20,0 30,-30 50,-30 20,0 30,30 50,30"/>',
    )
    .join("") +
  "</svg>";
assert.match(
  normalize(corelStyle),
  /M0 330 C200 330 300 30 500 30 700 30 800 330 1000 330/,
);
assert.throws(
  () => normalize(corelStyle.replace("c20", "a20")),
  /Unsupported SVG command/,
);

// Use the same code as the browser with a recording Path2D implementation.
const bundled = await build({
  entryPoints: [fileURLToPath(new URL("cut.ts", import.meta.url))],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  loader: { ".svg": "text" },
});
const { cut, geometryPadding } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundled.outputFiles[0].text).toString("base64")
);
class RecordingPath {
  points = [];
  moveTo(x, y) {
    this.points.push([x, y]);
  }
  lineTo(x, y) {
    this.points.push([x, y]);
  }
  bezierCurveTo(x1, y1, x2, y2, x3, y3) {
    const [x0, y0] = this.points.at(-1);
    for (let i = 1; i <= 12; i++) {
      const t = i / 12,
        s = 1 - t;
      this.points.push([
        s * s * s * x0 +
          3 * s * s * t * x1 +
          3 * s * t * t * x2 +
          t * t * t * x3,
        s * s * s * y0 +
          3 * s * s * t * y1 +
          3 * s * t * t * y2 +
          t * t * t * y3,
      ]);
    }
  }
  closePath() {}
}
globalThis.Path2D = RecordingPath;
const cross = (a, b, c) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function intersects(a, b, c, d) {
  if (
    Math.max(a[0], b[0]) < Math.min(c[0], d[0]) ||
    Math.max(c[0], d[0]) < Math.min(a[0], b[0]) ||
    Math.max(a[1], b[1]) < Math.min(c[1], d[1]) ||
    Math.max(c[1], d[1]) < Math.min(a[1], b[1])
  )
    return false;
  return (
    cross(a, b, c) * cross(a, b, d) < -1e-8 &&
    cross(c, d, a) * cross(c, d, b) < -1e-8
  );
}
for (const [w, h] of [
  [100, 100],
  [120, 90],
  [90, 120],
  [100, 10],
  [10, 100],
]) {
  for (const version of [2, 3, 4])
    for (let seed = 0; seed < 60; seed++) {
      const tiles = cut(4, 4, w, h, seed * 913 + 1, version),
        pad = geometryPadding(version) * Math.min(w, h);
      let total = 0;
      for (const { path, bounds } of tiles) {
        const ps = path.points;
        let area = 0;
        for (let i = 1; i < ps.length; i++) {
          const a = ps[i - 1],
            b = ps[i];
          assert(
            b[0] >= -pad - 1e-8 &&
              b[0] <= w + pad + 1e-8 &&
              b[1] >= -pad - 1e-8 &&
              b[1] <= h + pad + 1e-8,
            "Contour outside padding",
          );
          assert(
            b[0] >= bounds.left - 1e-8 &&
              b[0] <= bounds.right + 1e-8 &&
              b[1] >= bounds.top - 1e-8 &&
              b[1] <= bounds.bottom + 1e-8,
            "Pocket bounds contain silhouette",
          );
          area += a[0] * b[1] - a[1] * b[0];
          for (let j = i + 2; j < ps.length; j++)
            assert(
              !intersects(a, b, ps[j - 1], ps[j]),
              "Contour self-intersection",
            );
        }
        assert(area > 0);
        total += area / 2;
      }
      assert(
        Math.abs(total - 16 * w * h) < 1e-6,
        "Shared edges must preserve the whole image area",
      );
    }
}
console.log(
  "New geometry: no sampled self-intersections, all bounds and areas valid",
);
