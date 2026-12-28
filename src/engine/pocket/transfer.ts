export const transferDistance = 64;
export const transferSettleDuration = 120;

// Align the compositor layer's viewport position, not the stored piece position.
export function alignToPhysicalPixel(value: number, dpr: number) {
  return Math.round(value * dpr) / dpr;
}

export function transferScale(
  pocketScale: number,
  boardScale: number,
  fieldDistance: number,
  distance = transferDistance,
) {
  const t = Math.max(0, Math.min(1, fieldDistance / Math.max(1, distance)));
  // Smoothstep, with zero rate of change at both ends.
  const blend = t * t * (3 - 2 * t);
  return pocketScale + (boardScale - pocketScale) * blend;
}
