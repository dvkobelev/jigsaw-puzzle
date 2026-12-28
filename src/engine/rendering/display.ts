// Screen rendering is independent of the cached source-resolution sprites.
// A manual value caps DPR; it never supersamples past the device's resolution.
export const renderQualityOptions = [0, 50, 75, 100, 125, 150] as const;
export const autoRenderQuality = 200;

export function validRenderQuality(value: unknown): number {
  return typeof value === "number" &&
    renderQualityOptions.some((option) => option === value)
    ? value
    : 0;
}

export function deviceRatio() {
  const ratio = globalThis.devicePixelRatio;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}

export function renderRatio(quality: number, dpr: number) {
  return Math.min(
    dpr,
    (validRenderQuality(quality) || autoRenderQuality) / 100,
  );
}

// A resolution query must be recreated after each display/zoom change.
export function watchDeviceRatio(onChange: () => void) {
  let query: MediaQueryList;
  function watch() {
    query?.removeEventListener("change", watch);
    query = matchMedia(`(resolution: ${deviceRatio()}dppx)`);
    query.addEventListener("change", watch);
    onChange();
  }
  watch();
  return () => query.removeEventListener("change", watch);
}
