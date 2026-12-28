export const edgeGuardOptions = [0, 16, 24, 32, 40] as const;
export const recommendedEdgeGuard = 24;

export function validEdgeGuard(value: unknown): number {
  return typeof value === "number" &&
    edgeGuardOptions.some((option) => option === value)
    ? value
    : 0;
}

// Keep the toolbar and narrow landscape layout usable even in small windows.
export function effectiveEdgeGuard(
  value: number,
  width: number,
  height: number,
) {
  return Math.max(
    0,
    Math.min(
      validEdgeGuard(value),
      Math.floor((width - 300) / 2),
      Math.floor((height - 240) / 2),
    ),
  );
}
