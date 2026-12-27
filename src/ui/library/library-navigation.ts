export type LibraryTab = "gallery" | "parties";

export function isLibrarySwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy) * 1.5;
}

export function swipeLibraryTab(
  tab: LibraryTab,
  dx: number,
  dy: number,
): LibraryTab {
  // Native vertical scrolling takes priority over diagonal movement.
  if (!isLibrarySwipe(dx, dy)) return tab;
  return dx < 0 ? "parties" : "gallery";
}
