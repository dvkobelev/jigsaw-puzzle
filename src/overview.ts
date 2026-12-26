// The overview is a single, bounded field-composition buffer, separate from
// the detailed piece textures. Its scale must cover the screen pixels used.
export const overviewMinimumPieces = 64;
export const overviewMaxPiecePixels = 112;
export function overviewRaster(
  worldWidth: number,
  worldHeight: number,
  sourceScale: number,
  mobile: boolean,
) {
  const maxPixels = mobile ? 2_500_000 : 4_000_000;
  const maxSide = mobile ? 3072 : 4096;
  const scale = Math.min(
    sourceScale,
    Math.sqrt(maxPixels / (worldWidth * worldHeight)),
    maxSide / Math.max(worldWidth, worldHeight),
  );
  const width = Math.max(1, Math.floor(worldWidth * scale));
  const height = Math.max(1, Math.floor(worldHeight * scale));
  return {
    width,
    height,
    scaleX: width / worldWidth,
    scaleY: height / worldHeight,
    maxScale: Math.min(width / worldWidth, height / worldHeight),
  };
}
