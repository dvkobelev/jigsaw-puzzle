// The old and new bevel share the same bitmap: never start repainting until
// the old texture is fully transparent. A slow repaint extends the flat phase.
export const rotationDuration = 170;
export const rotationFadeOut = 45;
export const rotationFadeIn = 55;

const smooth = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function rotationLightOpacity(elapsed: number, readyAt?: number) {
  if (elapsed < rotationFadeOut) return 1 - smooth(elapsed / rotationFadeOut);
  if (readyAt === undefined) return 0;
  return smooth((elapsed - readyAt) / rotationFadeIn);
}
