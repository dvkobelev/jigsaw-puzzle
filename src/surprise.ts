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
