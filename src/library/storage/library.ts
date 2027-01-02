import { shuffled } from "../../shared/shuffle";
import {
  createStore,
  delMany,
  get,
  getMany,
  keys,
  promisifyRequest,
  setMany,
  update,
} from "idb-keyval";
import type { CameraView } from "../../engine/camera/camera";
import type { GeometryVersion } from "../../engine/geometry/cut";
import type { SortingBox } from "../../engine/board/boxes";
import type { Group } from "../../engine/board/workspace";
import { landscape } from "../images/scene";
import { builtins } from "../images/builtins";
export { builtins } from "../images/builtins";
import {
  assemblyProgress,
  legacyProgress,
  progressVersion,
  isPartyFinished,
} from "../../engine/board/progress";
import {
  imageSurpriseMode,
  mosaicCanvas,
  surpriseMosaicSide,
  type SurpriseMode,
} from "../images/surprise";

export type GalleryImage = {
  id: string;
  name: string;
  width: number;
  height: number;
  thumbnail?: Blob;
  thumbnailMosaicSide?: number;
  surpriseNumber?: number;
  surpriseMode?: Exclude<SurpriseMode, "none">;
  builtin?: true;
  category?: string;
  source?: string;
  thumbSource?: string;
};

export type Party = {
  id: string;
  imageId: string;
  cols: number;
  rows: number;
  seed: number;
  geometry: GeometryVersion;
  rotation?: boolean;
  progress: number;
  progressVersion: typeof progressVersion;
  elapsedMs?: number;
  // First visible piece in this party, independent of pocket layout.
  pocketAnchor?: number;
  // Per-party magnification relative to the global base pocket size.
  pocketZoom?: number;
  // World point at field centre and scale in CSS pixels.
  cameraView?: CameraView;
  // Old saves have no recorded duration before the timing feature.
  timePartial?: boolean;
  updatedAt: number;
};
export type PartyState = {
  groups: Group[];
  edgesOnly: boolean;
  boxes?: SortingBox[];
};
const imageMeta = (id: string) => "gallery-meta:" + id;
const imageData = (id: string) => "gallery-data:" + id;
const partyMeta = (id: string) => "party-meta:" + id;
const partyData = (id: string) => "party-data:" + id;
export const newId = () => crypto.randomUUID();

export async function decodeImage(blob: Blob) {
  const raw = await createImageBitmap(blob);
  const factor = Math.min(
    1,
    6144 / Math.max(raw.width, raw.height),
    Math.sqrt(18_000_000 / (raw.width * raw.height)),
  );
  if (factor === 1) return raw;
  try {
    return await createImageBitmap(raw, {
      resizeWidth: Math.max(1, Math.round(raw.width * factor)),
      resizeHeight: Math.max(1, Math.round(raw.height * factor)),
    });
  } finally {
    raw.close();
  }
}

async function thumbnail(image: ImageBitmap, surprise = false): Promise<Blob> {
  const canvas = surprise
    ? mosaicCanvas(image)
    : document.createElement("canvas");
  if (!surprise) {
    const scale = Math.min(1, 420 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("thumbnail failed"))),
      surprise ? "image/png" : "image/webp",
      0.83,
    ),
  );
}
async function nextSurpriseNumber() {
  let number = 0;
  // Atomic across tabs, and never decremented on deletion.
  await update<number>("surprise-counter", (previous) => {
    number = (previous ?? 0) + 1;
    return number;
  });
  return number;
}
async function describeImage(
  file: File,
  id: string = newId(),
  surprise: SurpriseMode = "none",
): Promise<GalleryImage> {
  const bitmap = await createImageBitmap(file);
  try {
    const thumb =
      surprise === "hidden"
        ? undefined
        : await thumbnail(bitmap, surprise === "mosaic");
    const surpriseNumber =
      surprise !== "none" ? await nextSurpriseNumber() : undefined;
    return {
      id,
      name:
        surpriseNumber === undefined ? file.name : `Сюрприз №${surpriseNumber}`,
      width: bitmap.width,
      height: bitmap.height,
      ...(thumb ? { thumbnail: thumb } : {}),
      ...(surprise === "mosaic"
        ? { thumbnailMosaicSide: surpriseMosaicSide }
        : {}),
      ...(surpriseNumber === undefined ? {} : { surpriseNumber }),
      ...(surprise === "none" ? {} : { surpriseMode: surprise }),
    };
  } finally {
    bitmap.close();
  }
}
export async function importImage(
  file: File,
  id?: string,
  surprise: SurpriseMode = "none",
) {
  if (id) {
    // Shared-file retries retain the original name and surprise number.
    const existing = await get<GalleryImage>(imageMeta(id));
    if (existing) return existing;
  }
  const meta = await describeImage(file, id, surprise);
  await setMany([
    [imageMeta(meta.id), meta],
    [imageData(meta.id), file],
  ]);
  return meta;
}
export async function openImage(image: GalleryImage) {
  if (image.id === "builtin:classic") return landscape();
  let blob: Blob | undefined;
  if (image.source) {
    const response = await fetch(image.source);
    if (!response.ok) throw new Error("builtin image unavailable");
    blob = await response.blob();
  } else blob = await get<Blob>(imageData(image.id));
  if (!blob) throw new Error("image missing");
  return decodeImage(blob);
}
export function saveParty(party: Party, state: PartyState) {
  // Snapshot mutable groups before the asynchronous IndexedDB transaction.
  return setMany([
    [partyMeta(party.id), party],
    [partyData(party.id), structuredClone(state)],
  ]);
}
export function savePartyMetadata(party: Party) {
  return setMany([[partyMeta(party.id), party]]);
}
export function openParty(id: string) {
  return get<PartyState>(partyData(id));
}
export function deleteParty(id: string) {
  return delMany([partyMeta(id), partyData(id)]);
}

async function allMetadata() {
  const allKeys = await keys<string>();
  const images = await getMany<GalleryImage>(
    allKeys.filter(
      (k) => typeof k === "string" && k.startsWith("gallery-meta:"),
    ),
  );
  const parties = await getMany<Party>(
    allKeys.filter((k) => typeof k === "string" && k.startsWith("party-meta:")),
  );
  return {
    images: [...builtins, ...images.filter((i): i is GalleryImage => !!i)],
    parties: parties
      .filter((p): p is Party => !!p)
      .sort((a, b) => b.updatedAt - a.updatedAt),
  };
}
const libraryStore = createStore("keyval-store", "keyval");

function needsMosaicUpgrade(image: GalleryImage) {
  return (
    imageSurpriseMode(image) === "mosaic" &&
    image.thumbnailMosaicSide !== surpriseMosaicSide
  );
}

// Refresh old mosaics sequentially after loading the library, without touching
// the stored originals, party records or hidden-mode images.
export async function upgradeMosaicThumbnails(
  images: GalleryImage[],
  onUpgrade: (image: GalleryImage) => void,
) {
  for (const image of images) {
    if (!needsMosaicUpgrade(image)) continue;
    try {
      const original = await get<Blob>(imageData(image.id));
      if (!original) continue;
      const bitmap = await decodeImage(original);
      let thumb: Blob;
      try {
        thumb = await thumbnail(bitmap, true);
      } finally {
        bitmap.close();
      }
      let upgraded: GalleryImage | undefined;
      // Re-read in a write transaction: do not recreate an image deleted
      // while its original was being decoded, or overwrite newer metadata.
      await libraryStore("readwrite", (store) => {
        const key = imageMeta(image.id);
        const request = store.get(key);
        request.onsuccess = () => {
          const current = request.result as GalleryImage | undefined;
          if (!current || !needsMosaicUpgrade(current)) return;
          upgraded = {
            ...current,
            thumbnail: thumb,
            thumbnailMosaicSide: surpriseMosaicSide,
          };
          store.put(upgraded, key);
        };
        return promisifyRequest(store.transaction);
      });
      if (upgraded) onUpgrade(upgraded);
    } catch {
      // Retain the old, safe mosaic and retry next time if decoding/storage fails.
    }
  }
}

export async function deleteImage(id: string) {
  if (builtins.some((image) => image.id === id)) throw new Error("builtin");
  // Check and remove related records in the same read/write transaction.
  // An active party must never be silently discarded, even from another tab.
  return libraryStore("readwrite", (store) => {
    let blocked = false;
    const request = store.getAll(
      IDBKeyRange.bound("party-meta:", "party-meta:\uffff"),
    );
    request.onsuccess = () => {
      const related = (request.result as Party[]).filter(
        (p) => p.imageId === id,
      );
      blocked = related.some((p) => !isPartyFinished(p));
      if (blocked) return;
      for (const p of related) {
        store.delete(partyMeta(p.id));
        store.delete(partyData(p.id));
      }
      store.delete(imageMeta(id));
      store.delete(imageData(id));
    };
    return promisifyRequest(store.transaction).then(() => {
      if (blocked) throw new Error("in use");
    });
  });
}

// Preserve the single saved game from pre-gallery versions. All new keys
// are written atomically; the old keys are removed only after success.
async function migrateLegacy() {
  if (await get("gallery-migrated")) return;
  const cfg = await get<{
    file?: File;
    cols: number;
    rows: number;
    seed?: number;
    geometry?: GeometryVersion;
  }>("config");
  const groups = await get<Group[]>("groups");
  const edgesOnly = await get<boolean>("edgesOnly");
  const entries: [string, unknown][] = [["gallery-migrated", true]];
  if (cfg && groups?.length) {
    let imageId = "builtin:classic";
    if (cfg.file) {
      const image = await describeImage(cfg.file, "legacy-image");
      imageId = image.id;
      entries.push([imageMeta(imageId), image], [imageData(imageId), cfg.file]);
    }
    const party: Party = {
      id: "legacy-party",
      imageId,
      cols: cfg.cols,
      rows: cfg.rows,
      seed: cfg.seed ?? 17,
      geometry: cfg.geometry ?? 1,
      progress: assemblyProgress(groups, cfg.cols * cfg.rows),
      progressVersion,
      updatedAt: Date.now(),
    };
    entries.push(
      [partyMeta(party.id), party],
      [partyData(party.id), { groups, edgesOnly: !!edgesOnly }],
    );
  }
  await setMany(entries);
  await delMany(["config", "groups", "edgesOnly"]).catch(() => {});
}
export async function loadLibrary() {
  await migrateLegacy();
  const library = await allMetadata();
  // Recalculate old parties once, even before a party is opened, so the
  // gallery and the active game always use the same progress metric.
  const outdated = library.parties.filter(
    (party) => party.progressVersion !== progressVersion,
  );
  if (!outdated.length) return library;
  const states = await getMany<PartyState>(
    outdated.map((p) => partyData(p.id)),
  );
  const migrated = new Map(
    outdated.map((party, index) => {
      const total = party.cols * party.rows;
      const groups = states[index]?.groups;
      const updated: Party = {
        ...party,
        progress: groups?.length
          ? assemblyProgress(groups, total, party.rotation)
          : legacyProgress(party.progress, total),
        progressVersion,
      };
      return [party.id, updated] as const;
    }),
  );
  await setMany(
    [...migrated.values()].map((party) => [partyMeta(party.id), party]),
  ).catch(() => {
    // Metadata can be recomputed in memory if storage is temporarily full.
  });
  return {
    ...library,
    parties: library.parties.map((p) => migrated.get(p.id) ?? p),
  };
}

// The installed PWA receives shared images from the local service worker.
// Stable IDs make a retry after interruption idempotent.
export async function importSharedImages(
  id: string,
  surprise: SurpriseMode = "none",
) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error("Invalid share ID");
  const key = "share-inbox:" + id;
  const files = await get<File[]>(key);
  if (!files?.length) throw new Error("Missing shared images");
  const images: GalleryImage[] = [];
  let failed = 0;
  const entries = files.map((file, i) => ({ file, i }));
  for (const { file, i } of surprise !== "none" ? shuffled(entries) : entries) {
    try {
      images.push(await importImage(file, "shared:" + id + ":" + i, surprise));
    } catch {
      failed++;
    }
  }
  await delMany([key]);
  return { images, failed };
}
