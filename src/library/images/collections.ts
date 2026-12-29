import type { GalleryImage } from "../storage/library";

export const collections = [
  { id: "kids", name: "Детские" },
  { id: "nature", name: "Природа" },
  { id: "architecture", name: "Архитектура" },
  { id: "custom", name: "Пользовательские" },
] as const;

export type CollectionId = (typeof collections)[number]["id"];

export function imageCollection(image: GalleryImage): CollectionId {
  if (!image.builtin) return "custom";
  return (
    collections.find(({ id }) => id !== "custom" && id === image.category)
      ?.id ?? "nature"
  );
}

export function collectionSummaries(
  images: readonly GalleryImage[],
  completedImages: ReadonlySet<string>,
) {
  return collections.map((collection) => {
    const members = images.filter(
      (image) => imageCollection(image) === collection.id,
    );
    // Keep the cover independent of progress sorting and IndexedDB read order.
    // Avoid even mosaic hints when normal covers are available.
    const candidates =
      collection.id === "custom"
        ? [...members].sort((a, b) => a.id.localeCompare(b.id))
        : members;
    const cover =
      candidates.find((image) => image.surpriseNumber === undefined) ??
      candidates[0];
    return {
      ...collection,
      cover,
      total: members.length,
      completed: members.filter((image) => completedImages.has(image.id))
        .length,
    };
  });
}
