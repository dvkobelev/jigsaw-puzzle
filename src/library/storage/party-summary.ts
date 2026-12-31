import { isPartyFinished, progressPercent } from "../../engine/board/progress";
import type { Party } from "./library";

export function latestActiveParties(parties: readonly Party[]) {
  const result = new Map<string, Party>();
  for (const party of parties) {
    if (isPartyFinished(party)) continue;
    const previous = result.get(party.imageId);
    if (!previous || party.updatedAt > previous.updatedAt)
      result.set(party.imageId, party);
  }
  return result;
}

export function latestActiveParty(
  parties: readonly Party[],
  availableImages?: ReadonlySet<string>,
) {
  let latest: Party | undefined;
  for (const party of parties) {
    if (
      isPartyFinished(party) ||
      (availableImages && !availableImages.has(party.imageId))
    )
      continue;
    if (!latest || party.updatedAt > latest.updatedAt) latest = party;
  }
  return latest;
}

export function partyDisplayPercent(party: Party) {
  return isPartyFinished(party)
    ? 100
    : Math.min(
        99,
        Math.round(progressPercent(party.progress, party.cols * party.rows)),
      );
}
