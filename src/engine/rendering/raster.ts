export const defaultRasterQuality = 250;
export const rasterQualityOptions = [100, 150, 200, 250, 300] as const;
export function validRasterQuality(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(100, Math.min(300, Math.round(value / 50) * 50))
    : defaultRasterQuality;
}

export const defaultRasterTarget = 128;
export const rasterTargetOptions = [64, 128, 192, 256, 384, 512] as const;
export function validRasterTarget(value: unknown): number {
  return typeof value === "number" &&
    rasterTargetOptions.some((option) => option === value)
    ? value
    : defaultRasterTarget;
}

// A zero value selects the existing device-specific automatic policy.
// Manual values are real limits, including on desktop.
export const rasterBudgetOptions = [0, 12, 24, 32, 48, 64, 96, 128] as const;
export function validRasterBudget(value: unknown): number {
  return typeof value === "number" &&
    rasterBudgetOptions.some((option) => option === value)
    ? value
    : 0;
}
export function autoRasterBudget(mobile: boolean) {
  return mobile ? 24 : 64;
}
export function budgetMiB(megapixels: number) {
  return Math.round((megapixels * 4_000_000) / 1048576);
}

export function rasterDimensions(
  width: number,
  height: number,
  pieceSide: number,
  count: number,
  quality: number,
  mobile: boolean,
  budgetSetting = 0,
  targetSetting = defaultRasterTarget,
) {
  // Upsample only small pieces. The target applies to the unpadded
  // shorter side, not a limit on the resolution of larger originals.
  const desired = Math.min(
    validRasterQuality(quality) / 100,
    Math.max(1, validRasterTarget(targetSetting) / pieceSide),
  );
  const manualBudget = validRasterBudget(budgetSetting);
  const budget = (manualBudget || autoRasterBudget(mobile)) * 1_000_000;
  const budgetScale = Math.sqrt(budget / (count * width * height));
  const sizeScale = 4096 / Math.max(width, height);
  // Auto mode preserves native desktop resolution, as in previous versions.
  // A manual budget is a hard cap on both desktop and mobile.
  const scale = Math.min(
    desired,
    mobile || manualBudget ? budgetScale : Math.max(1, budgetScale),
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
