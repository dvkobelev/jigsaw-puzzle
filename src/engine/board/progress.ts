import type { Group } from "./workspace";

export const progressVersion = 2 as const;

// A connected group of n pieces represents n-1 necessary joins.
// Only a single group containing the whole puzzle can reach the target.
export function progressTarget(total: number) {
  return Math.max(1, total - 1);
}

export function puzzleSolved(
  groups: readonly Group[],
  total: number,
  rotation = false,
) {
  return groups.some(
    (g) => g.ids.length === total && (!rotation || (!!g.locked && !g.angle)),
  );
}
export function assemblyProgress(
  groups: readonly Group[],
  total: number,
  rotation = false,
) {
  if (rotation && puzzleSolved(groups, total, true))
    return progressTarget(total);
  const target = progressTarget(total) - (rotation ? 1 : 0);
  if (total === 1) return puzzleSolved(groups, total, rotation) ? 1 : 0;
  return Math.min(
    target,
    groups.reduce((sum, group) => sum + Math.max(0, group.ids.length - 1), 0),
  );
}

// Older metadata stored the largest group's size. This lower bound is
// used only when its saved group data is unavailable for recalculation.
export function legacyProgress(largestGroup: number, total: number) {
  if (largestGroup >= total) return progressTarget(total);
  return Math.max(0, largestGroup - 1);
}

export function progressPercent(progress: number, total: number) {
  return Math.min(100, Math.max(0, (progress / progressTarget(total)) * 100));
}

// Legacy metadata used largest group size instead of joins. Be conservative
// when deciding whether saved parties may be deleted along with an image.
export function isPartyFinished(party: {
  cols: number;
  rows: number;
  progress: number;
  progressVersion?: number;
}) {
  const total = party.cols * party.rows;
  return (
    party.progress >=
    (party.progressVersion === progressVersion ? progressTarget(total) : total)
  );
}
