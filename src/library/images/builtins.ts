import { builtinFiles } from "./builtins.generated";
import labels from "./builtin-labels.json";
import type { GalleryImage } from "../storage/library";

const base = import.meta.env.BASE_URL;
const files = builtinFiles.map(({ source, thumbSource, ...image }) => ({
  ...image,
  builtin: true as const,
  source: base + source,
  thumbSource: base + thumbSource,
}));

// Older parties depend on the exact procedural picture and its original ID.
// Do not replace it with a lossy encoded asset.
const classic = {
  id: "builtin:classic",
  name: labels.classic.name,
  width: 4096,
  height: 3072,
  builtin: true as const,
  category: "nature",
  order: labels.classic.order,
};

export const builtins: GalleryImage[] = [...files, classic]
  .sort((a, b) => a.order - b.order)
  .map(({ order, ...image }) => image);
