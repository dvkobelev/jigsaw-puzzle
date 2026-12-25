// Canonicalize three open CorelDRAW Bézier curves without fitting or resampling.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const names = ["narrow", "medium", "wide"];
const attr = (tag, name) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "s"))?.[2];

function parse(d) {
  const tokens =
    d.match(/[a-z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? [];
  let i = 0,
    command,
    x = 0,
    y = 0;
  const points = [];
  function point(relative) {
    if (i + 1 >= tokens.length) throw Error("Incomplete SVG point");
    const a = Number(tokens[i++]),
      b = Number(tokens[i++]);
    if (!Number.isFinite(a) || !Number.isFinite(b))
      throw Error("Invalid SVG point");
    return [a + (relative ? x : 0), b + (relative ? y : 0)];
  }
  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i])) command = tokens[i++];
    const relative = command === command?.toLowerCase();
    switch (command?.toUpperCase()) {
      case "M": {
        if (points.length) throw Error("Expected one open curve per profile");
        [x, y] = point(relative);
        points.push([x, y]);
        command = relative ? "l" : "L";
        break;
      }
      case "C": {
        if (!points.length) throw Error("Curve must start with M");
        const a = point(relative),
          b = point(relative),
          c = point(relative);
        points.push(a, b, c);
        [x, y] = c;
        break;
      }
      case "L": {
        if (!points.length) throw Error("Curve must start with M");
        const [nx, ny] = point(relative);
        points.push(
          [x + (nx - x) / 3, y + (ny - y) / 3],
          [x + (2 * (nx - x)) / 3, y + (2 * (ny - y)) / 3],
          [nx, ny],
        );
        x = nx;
        y = ny;
        break;
      }
      default:
        throw Error(
          `Unsupported SVG command: ${command}; export open cubic curves`,
        );
    }
  }
  if (points.length < 4) throw Error("Empty curve");
  return points;
}

export function normalize(svg) {
  // Corel's exported paths already have absolute document coordinates.
  if (/\btransform\s*=/.test(svg))
    throw Error("Apply SVG transforms before export");
  const tags = svg.match(/<path\b[^>]*>/gi) ?? [];
  const paths = names.map((name, index) => {
    const tag = tags.filter((t) => attr(t, "id") === name);
    if (tag.length !== 1) throw Error(`Expected one path with id="${name}"`);
    const src = parse(attr(tag[0], "d") ?? "");
    const [ax, ay] = src[0],
      [bx, by] = src.at(-1);
    const dx = bx - ax,
      dy = by - ay,
      norm = dx * dx + dy * dy;
    if (!norm) throw Error("Curve endpoints coincide");
    const coordinates = src.map(([x, y]) => [
      (((x - ax) * dx + (y - ay) * dy) / norm) * 1000,
      ((-(x - ax) * dy + (y - ay) * dx) / norm) * 1000,
    ]);
    const ys = coordinates.map((p) => p[1]);
    const direction =
      Math.abs(Math.min(...ys)) >= Math.abs(Math.max(...ys)) ? 1 : -1;
    const baseline = 330 + index * 440;
    const fmt = (n) => String(Number(n.toFixed(3)));
    const pairs = coordinates.map(
      ([x, y]) => `${fmt(x)} ${fmt(baseline + direction * y)}`,
    );
    return `  <path id="${name}" d="M${pairs[0]} C${pairs.slice(1).join(" ")}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-25 0 1050 1370" fill="none" stroke="#262626" stroke-width="3" stroke-linecap="round">\n${paths.join("\n")}\n</svg>\n`;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , input, output] = process.argv;
  if (!input || !output)
    throw Error(
      "Usage: node scripts/normalize-profiles.mjs input.svg output.svg",
    );
  writeFileSync(output, normalize(readFileSync(input, "utf8")));
}
