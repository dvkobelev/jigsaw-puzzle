import { cut, bevel } from "./cut";
import { createWorkspace, type Group } from "./workspace";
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
) {
  const w = image.width / cols,
    h = image.height / rows,
    u = Math.min(w, h),
    pad = Math.ceil(0.33 * u) + 2;
  // A group stores a single offset relative to solved coordinates.
  const tiles = cut(cols, rows, w, h, seed).map(({ x, y, path }, i) => {
    const sprite = document.createElement("canvas");
    sprite.width = Math.ceil(w + 2 * pad);
    sprite.height = Math.ceil(h + 2 * pad);
    const ctx = sprite.getContext("2d")!;
    ctx.translate(pad, pad);
    ctx.clip(path);
    ctx.drawImage(
      image,
      x - pad,
      y - pad,
      sprite.width,
      sprite.height,
      -pad,
      -pad,
      sprite.width,
      sprite.height,
    );
    bevel(ctx, path, u, pad);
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
  });
  const width = image.width,
    height = image.height;
  const workspace = createWorkspace(width, height, cols, rows, 0.33 * u);
  const groups = saved ?? workspace.scatter();
  groups.forEach(workspace.clamp);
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
    prev: PointerEvent | undefined,
    frame = 0;
  function render(canvas: HTMLCanvasElement, list: Group[]) {
    const ctx = canvas.getContext("2d")!;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (canvas === base) {
      ctx.fillStyle = "#eceeeb";
      ctx.fillRect(workspace.left, workspace.top, width * 3, height * 3);
      ctx.strokeStyle = "#bec5c0";
      ctx.lineWidth = 1 / scale;
      ctx.strokeRect(workspace.left, workspace.top, width * 3, height * 3);
      ctx.fillStyle = "#d5dad6";
      ctx.fillRect(0, 0, width, height);
      ctx.strokeRect(0, 0, width, height);
    }
    if (list.length === 1 && list[0].ids.length === tiles.length) {
      ctx.drawImage(image, list[0].x, list[0].y);
      ctx.resetTransform();
      return;
    }
    for (const group of list)
      if (visible(group))
        for (const id of group.ids) {
          const t = tiles[id],
            x = t.x + group.x - pad,
            y = t.y + group.y - pad;
          if (
            x * scale + ox > canvas.width ||
            y * scale + oy > canvas.height ||
            (x + t.sprite.width) * scale + ox < 0 ||
            (y + t.sprite.height) * scale + oy < 0
          )
            continue;
          ctx.drawImage(t.sprite, x, y);
        }
    ctx.resetTransform();
  }
  function paint() {
    frame = 0;
    if (drag) render(top, [drag]);
    else render(base, groups);
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const ratio = Math.min(devicePixelRatio, 2);
  const usableHeight = () => Math.max(1, base.height - 70 * ratio);
  const minScale = () =>
    0.96 * Math.min(base.width / (3 * width), usableHeight() / (3 * height));
  function clampCamera() {
    const clampAxis = (
      offset: number,
      viewport: number,
      start: number,
      end: number,
    ) => {
      const size = (end - start) * scale;
      return size <= viewport
        ? (viewport - size) / 2 - start * scale
        : Math.max(viewport - end * scale, Math.min(-start * scale, offset));
    };
    ox = clampAxis(ox, base.width, workspace.left, workspace.right);
    oy = clampAxis(oy, usableHeight(), workspace.top, workspace.bottom);
  }
  function fit() {
    scale = Math.max(Number.EPSILON, minScale());
    clampCamera();
    request();
  }
  function zoom(f: number, x = base.width / 2, y = usableHeight() / 2) {
    if (prev) return;
    const next = Math.max(
      minScale(),
      Math.min(Math.max(minScale(), (800 * ratio) / u), scale * f),
    );
    f = next / scale;
    ox = x + (ox - x) * f;
    oy = y + (oy - y) * f;
    scale = next;
    clampCamera();
    request();
  }
  top.onwheel = (e) => {
    e.preventDefault();
    zoom(
      Math.exp(-Math.sign(e.deltaY) * 0.18),
      e.offsetX * ratio,
      e.offsetY * ratio,
    );
  };
  top.onpointerdown = (e) => {
    if (prev || e.button > 1) return;
    prev = e;
    top.setPointerCapture(e.pointerId);
    const x = (e.offsetX * ratio - ox) / scale,
      y = (e.offsetY * ratio - oy) / scale;
    const ctx = top.getContext("2d")!;
    if (e.button === 0)
      drag = groups.findLast(
        (g) =>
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
      render(
        base,
        groups.filter((g) => g !== drag),
      );
      request();
    }
  };
  top.onpointermove = (e) => {
    if (prev?.pointerId !== e.pointerId) return;
    const dx = (e.clientX - prev.clientX) * ratio,
      dy = (e.clientY - prev.clientY) * ratio;
    prev = e;
    if (drag) {
      drag.x += dx / scale;
      drag.y += dy / scale;
      workspace.clamp(drag);
    } else {
      ox += dx;
      oy += dy;
      clampCamera();
    }
    request();
  };
  function finish() {
    prev = undefined;
    if (!drag) return;
    const a = drag;
    drag = undefined;
    groups.splice(groups.indexOf(a), 1);
    let snapped = Math.hypot(a.x, a.y) <= u * 0.24;
    if (snapped) {
      a.x = 0;
      a.y = 0;
    }
    // Only true neighbours can join. Grow the queue as groups merge.
    for (const id of a.ids)
      for (const n of tiles[id].neighbors) {
        const b = owner[n];
        if (
          !b ||
          b === a ||
          !visible(b) ||
          Math.hypot(a.x - b.x, a.y - b.y) > u * 0.24
        )
          continue;
        if (!snapped) {
          a.x = b.x;
          a.y = b.y;
          snapped = true;
        }
        groups.splice(groups.indexOf(b), 1);
        for (const j of b.ids) {
          owner[j] = a;
          a.ids.push(j);
        }
      }
    workspace.clamp(a);
    groups.push(a);
    report();
    render(top, []);
    request();
  }
  top.onlostpointercapture = (e) => {
    if (prev?.pointerId === e.pointerId) finish();
  };
  const observer = new ResizeObserver(() => {
    finish();
    for (const c of [base, top]) {
      c.width = c.clientWidth * ratio;
      c.height = c.clientHeight * ratio;
    }
    fit();
  });
  observer.observe(top);
  report();
  return {
    setEdgesOnly(value: boolean) {
      if (prev) finish();
      edgesOnly = value && !frameComplete;
      report();
      request();
    },
    zoom,
    fit,
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      top.onwheel =
        top.onpointerdown =
        top.onpointermove =
        top.onlostpointercapture =
          null;
    },
  };
}
