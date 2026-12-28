import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  prepareBuiltinCatalog,
  writeBuiltinCatalog,
} from "../src/library/images/builtin-catalog.mjs";

const resolve = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const root = resolve("../public/images/");
const labels = JSON.parse(
  await readFile(resolve("../src/library/images/builtin-labels.json"), "utf8"),
);
const catalog = await prepareBuiltinCatalog(root, labels);
await writeBuiltinCatalog(
  resolve("../src/library/images/builtins.generated.ts"),
  catalog,
);
console.log(`Prepared ${catalog.images.length} built-in images`);
