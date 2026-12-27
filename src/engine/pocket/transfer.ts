export const transferDistance = 64;
export const transferSettleDuration = 120;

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
