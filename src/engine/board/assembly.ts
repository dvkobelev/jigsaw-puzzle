import { angleOf, worldPoint } from "./pose.ts";
import type { Group } from "./workspace";

export const defaultSnapTolerance = 35;
export function validSnapTolerance(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(50, Math.round(value)))
    : defaultSnapTolerance;
}

export const defaultAngleTolerance = 10;
export const maxAngleTolerance = 15;
export function validAngleTolerance(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(maxAngleTolerance, Math.round(value)))
    : defaultAngleTolerance;
}

type RotationSnap = {
  width: number;
  height: number;
  tolerance: number; // radians
  onAngleChange?: (group: Group) => void;
};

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
  rotation?: RotationSnap,
): number[] {
  const flash = new Set<number>();
  const compatible = (angle: number, target: number) => {
    if (angle === target) return true;
    if (!rotation?.tolerance) return false;
    const delta = angle - target;
    return (
      Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <=
      rotation.tolerance + 1e-10
    );
  };
  // Translations belong to the image origin, not to the piece. For differing
  // angles compare the same local contact point in both world-space poses.
  const near = (b: Group, id: number, neighbor = id) => {
    const angle = angleOf(a),
      target = angleOf(b);
    if (!compatible(angle, target)) return false;
    if (angle === target) return Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
    if (!rotation) return false;
    const x = (((id % cols) + (neighbor % cols) + 1) / 2) * rotation.width;
    const y =
      ((Math.floor(id / cols) + Math.floor(neighbor / cols) + 1) / 2) *
      rotation.height;
    const p = worldPoint(a, x, y),
      q = worldPoint(b, x, y);
    return Math.hypot(p.x - q.x, p.y - q.y) <= tolerance;
  };
  const setAngle = (angle: number) => {
    if (angleOf(a) === angle) return;
    rotation?.onAngleChange?.(a);
    if (angle) a.angle = angle;
    else delete a.angle;
  };
  const lock = () => {
    setAngle(0);
    a.locked = true;
    a.x = a.y = 0;
  };
  const origin: Group = { x: 0, y: 0, ids: [] };
  const maybeAnchor = () => {
    if (!compatible(angleOf(a), 0)) return false;
    if (!angleOf(a) && Math.hypot(a.x, a.y) > tolerance) return false;
    if (!a.ids.some((id) => isCorner(id, cols, rows) && near(origin, id)))
      return false;
    lock();
    for (const id of a.ids) if (isCorner(id, cols, rows)) flash.add(id);
    return true;
  };
  let aligned = maybeAnchor();
  function candidates() {
    const matches: { id: number; neighbor: number; group: Group }[] = [];
    for (const id of a.ids)
      for (const neighbor of neighbors[id]) {
        const group = owner[neighbor];
        if (
          group &&
          group !== a &&
          visible(group) &&
          // After the first join, preserve its reference orientation. A
          // stationary free group with a different angle can be moved later.
          (!aligned || group.locked || angleOf(a) === angleOf(group)) &&
          near(group, id, neighbor)
        )
          matches.push({ id, neighbor, group });
      }
    return matches;
  }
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
      setAngle(angleOf(b));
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
