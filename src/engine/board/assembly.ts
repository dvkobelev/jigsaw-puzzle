import { angleOf } from "./pose.ts";
import type { Group } from "./workspace";

export const defaultSnapTolerance = 30;
export function validSnapTolerance(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(50, Math.round(value)))
    : defaultSnapTolerance;
}

// Multi-source BFS: expand only across joined pieces, at most two edges.
export function connectionWave(
  contacts: number[],
  group: Group,
  neighbors: number[][],
): { id: number; depth: number }[] {
  const members = new Set(group.ids);
  const visited = new Set<number>();
  const wave: { id: number; depth: number }[] = [];
  function add(id: number, depth: number) {
    if (!members.has(id) || visited.has(id)) return;
    visited.add(id);
    wave.push({ id, depth });
  }
  contacts.forEach((id) => add(id, 0));
  for (const { id, depth } of wave)
    if (depth < 2)
      for (const neighbor of neighbors[id]) add(neighbor, depth + 1);
  return wave;
}

export function isCorner(id: number, cols: number, rows: number) {
  const x = id % cols,
    y = Math.floor(id / cols);
  return (x === 0 || x === cols - 1) && (y === 0 || y === rows - 1);
}

export function initializeAnchors(groups: Group[], cols: number, rows: number) {
  for (const g of groups) {
    // Migrate old saves: only corner-connected groups exactly at the origin
    // qualify as anchored. Other old placements remain movable.
    if (g.locked === undefined) {
      g.locked =
        angleOf(g) === 0 &&
        g.x === 0 &&
        g.y === 0 &&
        g.ids.some((id) => isCorner(id, cols, rows));
    }
    if (g.locked) {
      g.x = g.y = 0;
      delete g.angle;
    }
  }
}

export function connect(
  a: Group,
  groups: Group[],
  owner: Group[],
  neighbors: number[][],
  cols: number,
  rows: number,
  tolerance: number,
  visible: (group: Group) => boolean,
): number[] {
  const flash = new Set<number>();
  const nearOrigin = () => !angleOf(a) && Math.hypot(a.x, a.y) <= tolerance;
  const near = (b: Group) =>
    angleOf(a) === angleOf(b) && Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
  const lock = () => {
    a.locked = true;
    a.x = a.y = 0;
  };
  const maybeAnchor = () => {
    if (!nearOrigin() || !a.ids.some((id) => isCorner(id, cols, rows)))
      return false;
    lock();
    for (const id of a.ids) if (isCorner(id, cols, rows)) flash.add(id);
    return true;
  };
  function candidates() {
    const matches: { id: number; neighbor: number; group: Group }[] = [];
    for (const id of a.ids)
      for (const neighbor of neighbors[id]) {
        const group = owner[neighbor];
        if (group && group !== a && visible(group) && near(group))
          matches.push({ id, neighbor, group });
      }
    return matches;
  }
  let aligned = maybeAnchor();
  while (true) {
    const matches = candidates();
    if (!matches.length) break;
    // A fixed neighbour is always the reference for an approaching group.
    const match = matches.find((m) => m.group.locked) ?? matches[0];
    const b = match.group;
    if (b.locked) {
      lock();
      aligned = true;
    } else if (!aligned) {
      a.x = b.x;
      a.y = b.y;
      aligned = true;
    }
    flash.add(match.id);
    flash.add(match.neighbor);
    groups.splice(groups.indexOf(b), 1);
    for (const id of b.ids) {
      owner[id] = a;
      a.ids.push(id);
    }
    if (!a.locked) maybeAnchor();
  }
  return [...flash];
}
