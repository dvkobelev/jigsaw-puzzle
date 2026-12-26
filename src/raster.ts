export const defaultRasterQuality = 250;
export const rasterQualityOptions = [100, 150, 200, 250, 300] as const;
export function validRasterQuality(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(100, Math.min(300, Math.round(value / 50) * 50))
    : defaultRasterQuality;
}

export function rasterDimensions(
  width: number,
  height: number,
  pieceSide: number,
  count: number,
  quality: number,
  mobile: boolean,
) {
  // Upsample only small pieces. 128 px is the target for the unpadded
  // shorter side, not a limit on the resolution of larger originals.
  const desired = Math.min(
    validRasterQuality(quality) / 100,
    Math.max(1, 128 / pieceSide),
  );
  const budget = mobile ? 24_000_000 : 64_000_000;
  const budgetScale = Math.sqrt(budget / (count * width * height));
  const sizeScale = 4096 / Math.max(width, height);
  // Preserve native desktop resolution even if it exceeds the upscale budget.
  const scale = Math.min(
    desired,
    mobile ? budgetScale : Math.max(1, budgetScale),
    mobile ? sizeScale : Math.max(1, sizeScale),
  );
  const pixelWidth = Math.max(1, Math.floor(width * scale));
  const pixelHeight = Math.max(1, Math.floor(height * scale));
  return {
    width: pixelWidth,
    height: pixelHeight,
    scale,
    pixels: count * pixelWidth * pixelHeight,
  };
}

export type RasterInfo = ReturnType<typeof rasterDimensions>;
