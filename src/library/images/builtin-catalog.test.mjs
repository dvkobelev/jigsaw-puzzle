import assert from "node:assert/strict";
import { mkdtemp, mkdir, rename, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  prepareBuiltinCatalog,
  writeBuiltinCatalog,
} from "./builtin-catalog.mjs";

const root = await mkdtemp(path.join(tmpdir(), "jigsaw-catalog-"));
try {
  const nested = path.join(root, "kids", "space");
  await mkdir(nested, { recursive: true });
  const image = (width, height) =>
    sharp({ create: { width, height, channels: 3, background: "#6799ad" } });
  const rocket = path.join(nested, "rocket.jpeg");
  await image(800, 600).jpeg().withMetadata({ orientation: 6 }).toFile(rocket);
  await image(24, 32).png().toFile(path.join(root, "small-picture.png"));
  const original = await readFile(rocket);
  const labels = { rocket: { name: "Космическая ракета", order: 4 } };
  const catalog = await prepareBuiltinCatalog(root, labels);
  const entry = catalog.images.find(({ id }) => id === "builtin:rocket");
  assert.deepEqual(entry, {
    id: "builtin:rocket",
    name: "Космическая ракета",
    width: 600,
    height: 800,
    category: "kids/space",
    source: "images/kids/space/rocket.jpeg",
    thumbSource: "images/kids/space/rocket-thumb.webp",
    order: 4,
  });
  const thumb = await sharp(path.join(nested, "rocket-thumb.webp")).metadata();
  assert.equal(thumb.format, "webp");
  assert.equal(thumb.width, 360);
  assert.equal(thumb.height, 480);
  assert.equal(catalog.images.length, 2);
  assert.equal(catalog.images[1].name, "small picture");
  const small = await sharp(
    path.join(root, "small-picture-thumb.webp"),
  ).metadata();
  assert.equal(small.width, 24);
  assert.equal(small.height, 32);
  assert.deepEqual(await readFile(rocket), original);
  assert.ok(catalog.maxBuiltinFileSize >= original.length);
  const manifest = path.join(root, "catalog.ts");
  await writeBuiltinCatalog(manifest, catalog);
  const before = await readFile(manifest, "utf8");
  await writeBuiltinCatalog(
    manifest,
    await prepareBuiltinCatalog(root, labels),
  );
  assert.equal(
    await readFile(manifest, "utf8"),
    before,
    "deterministic catalog",
  );
  await rename(rocket, path.join(root, "rocket.jpeg"));
  const moved = await prepareBuiltinCatalog(root, labels);
  const movedEntry = moved.images.find(({ id }) => id === entry.id);
  assert.equal(movedEntry.name, entry.name);
  assert.equal(movedEntry.category, undefined);
  assert.equal(movedEntry.source, "images/rocket.jpeg");
  await assert.rejects(stat(path.join(nested, "rocket-thumb.webp")), {
    code: "ENOENT",
  });
  await image(10, 10).png().toFile(path.join(nested, "rocket.png"));
  await assert.rejects(
    prepareBuiltinCatalog(root, labels),
    /Duplicate built-in image ID: rocket/,
  );
  console.log(
    "Recursive catalog, EXIF, thumbnails, stable IDs, title overrides and duplicate detection passed",
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
