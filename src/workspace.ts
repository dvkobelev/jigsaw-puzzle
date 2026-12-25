export type Group = { x: number; y: number; ids: number[]; locked?: boolean };

export function createWorkspace(
  width: number,
  height: number,
  cols: number,
  rows: number,
  pad: number,
) {
  const w = width / cols,
    h = height / rows;
  const left = -width,
    right = 2 * width,
    top = -height,
    bottom = 2 * height;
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
    const slots: { x: number; y: number }[] = [];
    // Four non-overlapping strips form the ring surrounding the assembly area.
    // Allocate cells large enough for each silhouette, including its padding.
    const padX = cols > 1 ? pad : 0,
      padY = rows > 1 ? pad : 0;
    for (const [x0, y0, areaW, areaH] of [
      [left, top, 3 * width, height],
      [left, height, 3 * width, height],
      [left, 0, width, height],
      [width, 0, width, height],
    ]) {
      const nx = Math.floor(areaW / (w + 2 * padX) + 1e-8),
        ny = Math.floor(areaH / (h + 2 * padY) + 1e-8);
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const cellW = areaW / nx,
            cellH = areaH / ny;
          slots.push({
            x:
              x0 +
              x * cellW +
              padX +
              Math.random() * Math.max(0, cellW - w - 2 * padX),
            y:
              y0 +
              y * cellH +
              padY +
              Math.random() * Math.max(0, cellH - h - 2 * padY),
          });
        }
    }
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    return Array.from({ length: cols * rows }, (_, id) => ({
      x: slots[id].x - (id % cols) * w,
      y: slots[id].y - Math.floor(id / cols) * h,
      ids: [id],
    }));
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
    const margin = Math.min(pad, Math.min(w, h) * 0.33);
    group.x = Math.max(
      left - minX + (cols > 1 ? margin : 0),
      Math.min(right - maxX - (cols > 1 ? margin : 0), group.x),
    );
    group.y = Math.max(
      top - minY + (rows > 1 ? margin : 0),
      Math.min(bottom - maxY - (rows > 1 ? margin : 0), group.y),
    );
  }
  return {
    left,
    right,
    top,
    bottom,
    isEdge,
    hasEdge,
    frameComplete,
    scatter,
    clamp,
  };
}
