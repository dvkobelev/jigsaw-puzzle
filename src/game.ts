import { cut, bevel, geometryPadding, type GeometryVersion } from "./cut";
import { connect, initializeAnchors } from "./assembly";
import { boardPalette, defaultBackground } from "./colors";
import { createWorkspace, type Group } from "./workspace";
import {
  resizeCamera,
  transformCamera,
  pinch,
  type Point,
  type Viewport,
} from "./camera";
export type { Group } from "./workspace";
export type Picture = HTMLCanvasElement | ImageBitmap;
export function game(
  base: HTMLCanvasElement,
  top: HTMLCanvasElement,
  image: Picture,
  cols: number,
  rows: number,
  seed: number,
  saved: Group[] | undefined,
  update: (groups: Group[], frameComplete: boolean, edgesOnly: boolean) => void,
  initialEdgesOnly = false,
  background = defaultBackground,
  geometry: GeometryVersion = 4,
) {
  const w = image.width / cols,
    h = image.height / rows,
    u = Math.min(w, h),
    margin = geometryPadding(geometry) * u,
    pad = Math.ceil(margin) + 2;
  const spriteWidth = Math.ceil(w + 2 * pad),
    spriteHeight = Math.ceil(h + 2 * pad);
  // Mobile browsers have tighter canvas memory limits. Retain the original
  // image and logical tile sizes, but cap the total cached sprite pixel count.
  const rasterScale = matchMedia("(pointer: coarse)").matches
    ? Math.min(
        1,
        Math.sqrt(24_000_000 / (cols * rows * spriteWidth * spriteHeight)),
        4096 / Math.max(spriteWidth, spriteHeight),
      )
    : 1;
  // A group stores a single offset relative to solved coordinates.
  const tiles = cut(cols, rows, w, h, seed, geometry).map(
    ({ x, y, path }, i) => {
      const sprite = document.createElement("canvas");
      sprite.width = Math.max(1, Math.floor(spriteWidth * rasterScale));
      sprite.height = Math.max(1, Math.floor(spriteHeight * rasterScale));
      const ctx = sprite.getContext("2d")!;
      ctx.scale(sprite.width / spriteWidth, sprite.height / spriteHeight);
      ctx.translate(pad, pad);
      ctx.clip(path);
      ctx.drawImage(
        image,
        x - pad,
        y - pad,
        spriteWidth,
        spriteHeight,
        -pad,
        -pad,
        spriteWidth,
        spriteHeight,
      );
      bevel(ctx, path, u, pad, geometry, spriteWidth, spriteHeight);
      return {
        x,
        y,
        path,
        sprite,
        neighbors: [
          i % cols ? i - 1 : -1,
          i % cols < cols - 1 ? i + 1 : -1,
          i - cols,
          i + cols,
        ],
      };
    },
  );
  const width = image.width,
    height = image.height;
  const workspace = createWorkspace(width, height, cols, rows, margin);
  const groups = saved ?? workspace.scatter();
  initializeAnchors(groups, cols, rows);
  groups.forEach(workspace.clamp);
  const neighbors = tiles.map((t) => t.neighbors);
  let palette = boardPalette(background);
  let frameComplete = workspace.frameComplete(groups);
  let edgesOnly = initialEdgesOnly && !frameComplete;
  const visible = (g: Group) => !edgesOnly || workspace.hasEdge(g);
  function report() {
    frameComplete = workspace.frameComplete(groups);
    if (frameComplete) edgesOnly = false;
    update(groups, frameComplete, edgesOnly);
  }
  const owner: Group[] = [];
  groups.forEach((g) => g.ids.forEach((id) => (owner[id] = g)));
  let scale = 1,
    ox = 0,
    oy = 0,
    drag: Group | undefined,
    dragStart: Point | undefined,
    viewport: Viewport | undefined,
    ratio = Math.min(devicePixelRatio || 1, 2),
    frame = 0;
  let baseDirty = true;
  let flashes: number[] = [];
  let flashUntil = 0;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function render(canvas: HTMLCanvasElement, list: Group[]) {
    const ctx = canvas.getContext("2d")!;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (canvas === base) {
      ctx.fillStyle = palette.surface;
      ctx.fillRect(workspace.left, workspace.top, width * 3, height * 3);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1 / scale;
      ctx.strokeRect(workspace.left, workspace.top, width * 3, height * 3);
      ctx.fillStyle = palette.field;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeRect(0, 0, width, height);
    }
    if (list.length === 1 && list[0].ids.length === tiles.length) {
      ctx.drawImage(image, list[0].x, list[0].y);
      ctx.resetTransform();
      return;
    }
    const ordered =
      canvas === base
        ? [...list.filter((g) => g.locked), ...list.filter((g) => !g.locked)]
        : list;
    for (const group of ordered)
      if (visible(group))
        for (const id of group.ids) {
          const t = tiles[id],
            x = t.x + group.x - pad,
            y = t.y + group.y - pad;
          if (
            x * scale + ox > canvas.width ||
            y * scale + oy > canvas.height ||
            (x + spriteWidth) * scale + ox < 0 ||
            (y + spriteHeight) * scale + oy < 0
          )
            continue;
          ctx.drawImage(t.sprite, x, y, spriteWidth, spriteHeight);
        }
    ctx.resetTransform();
  }
  function paint(now: number) {
    frame = 0;
    if (baseDirty) {
      render(base, drag ? groups.filter((g) => g !== drag) : groups);
      baseDirty = false;
    }
    render(top, drag ? [drag] : []);
    if (now < flashUntil) {
      const ctx = top.getContext("2d")!;
      const alpha = 0.32 * Math.pow((flashUntil - now) / 420, 1.5);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      ctx.fillStyle = "#fff6d5";
      ctx.globalAlpha = alpha;
      for (const id of flashes) {
        const t = tiles[id],
          g = owner[id];
        if (!visible(g)) continue;
        ctx.save();
        ctx.translate(t.x + g.x, t.y + g.y);
        ctx.fill(t.path);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.resetTransform();
      request(false);
    }
  }
  function request(redrawBase = true) {
    baseDirty ||= redrawBase;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const pointers = new Map<number, Point & { type: string }>();
  const camera = () => ({ scale, x: ox, y: oy });
  function setCamera(next: ReturnType<typeof camera>) {
    ({ scale, x: ox, y: oy } = next);
  }
  const minScale = () =>
    0.96 * Math.min(base.width / (3 * width), base.height / (3 * height));
  function clampCamera() {
    // Limit the world point at the centre, not the viewport edges.
    // The camera therefore stays stable when a resize exposes extra space.
    ox = Math.max(
      base.width / 2 - workspace.right * scale,
      Math.min(base.width / 2 - workspace.left * scale, ox),
    );
    oy = Math.max(
      base.height / 2 - workspace.bottom * scale,
      Math.min(base.height / 2 - workspace.top * scale, oy),
    );
  }
  function fit() {
    cancelDrag();
    clearPointers();
    scale = Math.max(Number.EPSILON, minScale());
    ox = (base.width - width * scale) / 2;
    oy = (base.height - height * scale) / 2;
    request();
  }
  function boundedScale(factor: number) {
    // A larger viewport may have a larger fit scale after resize.
    // Never force an unexpected jump back to that fit scale.
    return Math.max(
      Math.min(scale, minScale()),
      Math.min(Math.max(scale, minScale(), (800 * ratio) / u), scale * factor),
    );
  }
  function zoom(factor: number, x = base.width / 2, y = base.height / 2) {
    if (pointers.size) return;
    const at = { x, y };
    setCamera(transformCamera(camera(), at, at, boundedScale(factor)));
    clampCamera();
    request();
  }
  function localPoint(e: MouseEvent): Point {
    const rect = top.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * base.width) / Math.max(1, rect.width),
      y: ((e.clientY - rect.top) * base.height) / Math.max(1, rect.height),
    };
  }
  top.oncontextmenu = (e) => e.preventDefault();
  top.onwheel = (e) => {
    e.preventDefault();
    const at = localPoint(e);
    zoom(Math.exp(-Math.sign(e.deltaY) * 0.18), at.x, at.y);
  };
  function cancelDrag() {
    if (!drag) return;
    if (dragStart) {
      drag.x = dragStart.x;
      drag.y = dragStart.y;
    }
    drag = undefined;
    dragStart = undefined;
    request();
  }
  function clearPointers() {
    const ids = [...pointers.keys()];
    pointers.clear();
    for (const id of ids)
      if (top.hasPointerCapture(id)) top.releasePointerCapture(id);
  }
  top.onpointerdown = (e) => {
    if (e.button > 1 || pointers.size >= 2 || pointers.has(e.pointerId)) return;
    if (
      pointers.size &&
      (e.pointerType !== "touch" ||
        [...pointers.values()].some((p) => p.type !== "touch"))
    )
      return;
    const point = localPoint(e);
    pointers.set(e.pointerId, { ...point, type: e.pointerType });
    top.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      // A second finger means navigation, never an accidental piece drop.
      cancelDrag();
      return;
    }
    const x = (point.x - ox) / scale,
      y = (point.y - oy) / scale;
    const ctx = top.getContext("2d")!;
    if (e.button === 0)
      drag = groups.findLast(
        (g) =>
          !g.locked &&
          visible(g) &&
          g.ids.some((id) => {
            const t = tiles[id],
              a = x - g.x - t.x,
              b = y - g.y - t.y;
            return (
              a >= -pad &&
              a <= w + pad &&
              b >= -pad &&
              b <= h + pad &&
              ctx.isPointInPath(t.path, a, b)
            );
          }),
      );
    if (drag) {
      dragStart = { x: drag.x, y: drag.y };
      request();
    }
  };
  top.onpointermove = (e) => {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const current = { ...localPoint(e), type: previous.type };
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(
        ([id]) => id !== e.pointerId,
      )![1];
      const before = pinch(previous, other),
        after = pinch(current, other);
      const factor =
        before.distance > 0.5 ? after.distance / before.distance : 1;
      setCamera(
        transformCamera(
          camera(),
          before.center,
          after.center,
          boundedScale(factor),
        ),
      );
      clampCamera();
    } else {
      const dx = current.x - previous.x,
        dy = current.y - previous.y;
      if (drag) {
        drag.x += dx / scale;
        drag.y += dy / scale;
        workspace.clamp(drag);
      } else {
        ox += dx;
        oy += dy;
        clampCamera();
      }
    }
    pointers.set(e.pointerId, current);
    request(!drag);
  };
  function finish() {
    if (!drag) return;
    const a = drag;
    drag = undefined;
    dragStart = undefined;
    groups.splice(groups.indexOf(a), 1);
    const joined = connect(
      a,
      groups,
      owner,
      neighbors,
      cols,
      rows,
      u * 0.24,
      visible,
    );
    if (joined.length && !reducedMotion) {
      flashes = joined;
      flashUntil = performance.now() + 420;
    }
    workspace.clamp(a);
    groups.push(a);
    report();
    render(top, []);
    request();
  }
  top.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (top.hasPointerCapture(e.pointerId))
      top.releasePointerCapture(e.pointerId);
    if (!pointers.size) finish();
  };
  function cancelPointer(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    cancelDrag();
    clearPointers();
  }
  top.onpointercancel = top.onlostpointercapture = cancelPointer;
  function resize() {
    const nextRatio = Math.min(devicePixelRatio || 1, 2);
    const rect = top.getBoundingClientRect();
    const next = {
      width: Math.round(rect.width * nextRatio),
      height: Math.round(rect.height * nextRatio),
      ratio: nextRatio,
    };
    if (!next.width || !next.height) return;
    if (
      viewport &&
      next.width === viewport.width &&
      next.height === viewport.height &&
      next.ratio === viewport.ratio
    )
      return;
    cancelDrag();
    clearPointers();
    for (const c of [base, top]) {
      c.width = next.width;
      c.height = next.height;
    }
    ratio = nextRatio;
    if (viewport) {
      setCamera(resizeCamera(camera(), viewport, next));
      request();
    } else fit();
    viewport = next;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(top);
  window.addEventListener("resize", resize);
  // A monitor change can update DPR without changing the CSS dimensions.
  let dprQuery: MediaQueryList;
  function watchDpr() {
    dprQuery?.removeEventListener("change", watchDpr);
    dprQuery = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    dprQuery.addEventListener("change", watchDpr);
    resize();
  }
  watchDpr();
  report();
  return {
    setBackground(color: string) {
      palette = boardPalette(color);
      request();
    },
    setEdgesOnly(value: boolean) {
      cancelDrag();
      clearPointers();
      edgesOnly = value && !frameComplete;
      report();
      request();
    },
    zoom,
    fit,
    destroy() {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      dprQuery.removeEventListener("change", watchDpr);
      clearPointers();
      cancelAnimationFrame(frame);
      for (const { sprite } of tiles) sprite.width = sprite.height = 0;
      top.oncontextmenu = null;
      top.onwheel =
        top.onpointerdown =
        top.onpointermove =
        top.onpointerup =
        top.onpointercancel =
        top.onlostpointercapture =
          null;
    },
  };
}
