export type SurpriseMode = "none" | "mosaic" | "hidden";

export function validSurpriseMode(value: unknown): SurpriseMode {
  // v0.29 stored the import preference as a boolean string.
  if (value === "true" || value === "mosaic") return "mosaic";
  return value === "hidden" ? "hidden" : "none";
}

export function imageSurpriseMode(image: {
  surpriseNumber?: number;
  surpriseMode?: Exclude<SurpriseMode, "none">;
}): SurpriseMode {
  return image.surpriseNumber === undefined
    ? "none"
    : (image.surpriseMode ?? "mosaic");
}

export function formatApproximateSide(width: number, height: number) {
  const side = Math.round(Math.sqrt(width * height) / 500) * 500;
  return side === 0 ? "< 500 px" : `≈ ${side} px`;
}

// Keep this pool stable: consecutive visible surprise numbers cycle through it.
const surpriseAnimals = [
  "bird",
  "cat",
  "dog",
  "fish",
  "rabbit",
  "rat",
  "snail",
  "squirrel",
  "turtle",
  "worm",
  "bug",
  "shrimp",
] as const;

export function surpriseAnimal(surpriseNumber: number) {
  return surpriseAnimals[(surpriseNumber - 1) % surpriseAnimals.length];
}

export const surpriseMosaicSide = 8;

// Keep the image proportions while limiting the longest side to eight cells.
export function mosaicSize(width: number, height: number) {
  const scale = surpriseMosaicSide / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

type MosaicPicture = CanvasImageSource & { width: number; height: number };

export function mosaicCanvas(image: MosaicPicture) {
  const canvas = document.createElement("canvas");
  const size = mosaicSize(image.width, image.height);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function paintMosaic(
  ctx: CanvasRenderingContext2D,
  image: MosaicPicture,
  width: number,
  height: number,
) {
  const mosaic = mosaicCanvas(image);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mosaic, 0, 0, width, height);
  ctx.restore();
}

// Hidden previews are DOM placeholders and never reach this pixel renderer.
export function paintPreview(
  ctx: CanvasRenderingContext2D,
  image: MosaicPicture,
  width: number,
  height: number,
  mode: Exclude<SurpriseMode, "hidden">,
) {
  if (mode === "mosaic") paintMosaic(ctx, image, width, height);
  else if (mode === "none") ctx.drawImage(image, 0, 0, width, height);
}
