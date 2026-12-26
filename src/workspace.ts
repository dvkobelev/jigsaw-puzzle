export type Group = {
  x: number;
  y: number;
  ids: number[];
  locked?: boolean;
  inPocket?: boolean;
};

export type WorkspaceMargins = { x: number; y: number };

export function createWorkspace(
  width: number,
  height: number,
  cols: number,
  rows: number,
  pad: number,
  initialMargins: WorkspaceMargins = { x: width, y: height },
) {
  const w = width / cols,
    h = height / rows;
  const margins = { x: width, y: height };
  function expand(next: WorkspaceMargins) {
    const x = Number.isFinite(next?.x)
      ? Math.max(margins.x, next.x)
      : margins.x;
    const y = Number.isFinite(next?.y)
      ? Math.max(margins.y, next.y)
      : margins.y;
    if (x === margins.x && y === margins.y) return false;
    Object.assign(margins, { x, y });
    return true;
  }
  expand(initialMargins);
  const isEdge = (id: number) =>
    id % cols === 0 ||
    id % cols === cols - 1 ||
    id < cols ||
    id >= cols * (rows - 1);
  const hasEdge = (group: Group) => group.ids.some(isEdge);
  const edgeCount = cols * rows - Math.max(0, cols - 2) * Math.max(0, rows - 2);
  const frameComplete = (groups: Group[]) =>
    groups.some((group) => group.ids.filter(isEdge).length === edgeCount);

  function scatter(): Group[] {
    // Four non-overlapping strips form the ring surrounding the assembly area.
    // Sample distinct slots without allocating every cell (a panorama may
    // have millions of candidate positions on a tall phone).
    const { x: mx, y: my } = margins;
    const padX = cols > 1 ? pad : 0,
      padY = rows > 1 ? pad : 0;
    const strips = [
      [-mx, -my, width + 2 * mx, my],
      [-mx, height, width + 2 * mx, my],
      [-mx, 0, mx, height],
      [width, 0, mx, height],
    ].map(([x, y, aw, ah]) => {
      const nx = Math.floor(aw / (w + 2 * padX) + 1e-8);
      const ny = Math.floor(ah / (h + 2 * padY) + 1e-8);
      return { x, y, aw, ah, nx, ny, count: nx * ny };
    });
    let count = strips.reduce((total, strip) => total + strip.count, 0);
    const swaps = new Map<number, number>();
    return Array.from({ length: cols * rows }, (_, id) => {
      const index = Math.floor(Math.random() * count);
      let slot = swaps.get(index) ?? index;
      count--;
      swaps.set(index, swaps.get(count) ?? count);
      swaps.delete(count);
      const strip = strips.find((s) => {
        if (slot < s.count) return true;
        slot -= s.count;
        return false;
      })!;
      const cellW = strip.aw / strip.nx,
        cellH = strip.ah / strip.ny;
      return {
        x:
          strip.x +
          (slot % strip.nx) * cellW +
          padX +
          Math.random() * Math.max(0, cellW - w - 2 * padX) -
          (id % cols) * w,
        y:
          strip.y +
          Math.floor(slot / strip.nx) * cellH +
          padY +
          Math.random() * Math.max(0, cellH - h - 2 * padY) -
          Math.floor(id / cols) * h,
        ids: [id],
      };
    });
  }
  function clamp(group: Group) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const id of group.ids) {
      const x = (id % cols) * w,
        y = Math.floor(id / cols) * h;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    }
    const margin = pad;
    group.x = Math.max(
      -margins.x - minX + (cols > 1 ? margin : 0),
      Math.min(width + margins.x - maxX - (cols > 1 ? margin : 0), group.x),
    );
    group.y = Math.max(
      -margins.y - minY + (rows > 1 ? margin : 0),
      Math.min(height + margins.y - maxY - (rows > 1 ? margin : 0), group.y),
    );
  }
  return {
    get left() {
      return -margins.x;
    },
    get right() {
      return width + margins.x;
    },
    get top() {
      return -margins.y;
    },
    get bottom() {
      return height + margins.y;
    },
    get margins() {
      return { ...margins };
    },
    expand,
    isEdge,
    hasEdge,
    frameComplete,
    scatter,
    clamp,
  };
}
