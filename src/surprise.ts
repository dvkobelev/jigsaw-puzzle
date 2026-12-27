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

export function formatMegapixels(width: number, height: number) {
  const megapixels = (width * height) / 1_000_000;
  return megapixels < 0.1
    ? "Менее 0,1 Мп"
    : new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(
        megapixels,
      ) + " Мп";
}

export const surpriseMosaicSide = 5;

// Keep the image proportions while limiting the longest side to five cells.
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

export function shuffled<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// The fully hidden mode does not draw the source or derive any colors from it.
export function paintPreview(
  ctx: CanvasRenderingContext2D,
  image: MosaicPicture,
  width: number,
  height: number,
  mode: SurpriseMode,
) {
  if (mode === "hidden") {
    ctx.fillStyle = "#d5ded8";
    ctx.fillRect(0, 0, width, height);
  } else if (mode === "mosaic") paintMosaic(ctx, image, width, height);
  else ctx.drawImage(image, 0, 0, width, height);
}
