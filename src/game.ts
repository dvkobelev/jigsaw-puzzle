import Manufacturer from "headbreaker/src/manufacturer";
import { flipflop } from "headbreaker/src/sequence";

export type Group = { x: number; y: number; ids: number[] };
export type Picture = HTMLCanvasElement | ImageBitmap;
export function game(
  base: HTMLCanvasElement,
  top: HTMLCanvasElement,
  image: Picture,
  cols: number,
  rows: number,
  saved: Group[] | undefined,
  update: (groups: Group[]) => void,
) {
  const factory = new Manufacturer();
  factory.withDimensions(cols, rows);
  factory.withInsertsGenerator(flipflop);
  const w = image.width / cols,
    h = image.height / rows,
    u = Math.min(w, h),
    pad = Math.ceil(0.25 * u) + 2;
  // A group stores a single offset relative to solved coordinates.
  const tiles = factory.build().pieces.map((piece, i) => {
    const x = (i % cols) * w,
      y = Math.floor(i / cols) * h;
    const path = new Path2D();
    path.moveTo(0, 0);
    function edge(
      x: number,
      y: number,
      dx: number,
      dy: number,
      length: number,
      insert: typeof piece.up,
    ) {
      if (!insert.isNone()) {
        const sign = insert.isTab() ? 1 : -1;
        function pt(t: number, d: number): [number, number] {
          const a = length / 2 + t * u,
            b = d * u * sign;
          return [x + dx * a + dy * b, y + dy * a - dx * b];
        }
        path.lineTo(...pt(-0.13, 0));
        path.bezierCurveTo(
          ...pt(-0.01, 0),
          ...pt(-0.135, 0.08),
          ...pt(-0.135, 0.125),
        );
        path.bezierCurveTo(
          ...pt(-0.135, 0.28),
          ...pt(0.135, 0.28),
          ...pt(0.135, 0.125),
        );
        path.bezierCurveTo(...pt(0.135, 0.08), ...pt(0.01, 0), ...pt(0.13, 0));
      }
      path.lineTo(x + dx * length, y + dy * length);
    }
    edge(0, 0, 1, 0, w, piece.up);
    edge(w, 0, 0, 1, h, piece.right);
    edge(w, h, -1, 0, w, piece.down);
    edge(0, h, 0, -1, h, piece.left);
    path.closePath();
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
    ctx.lineWidth = Math.max(1, u * 0.014);
    ctx.strokeStyle = "#131b2599";
    ctx.stroke(path);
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
  const slots = tiles.map((_, i) => i);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const groups =
    saved ??
    tiles.map(({ x, y }, i) => ({
      x: ((slots[i] % cols) + 0.5) * w * 1.52 - w / 2 - x,
      y: (Math.floor(slots[i] / cols) + 0.5) * h * 1.52 - h / 2 - y,
      ids: [i],
    }));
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
    for (const group of list)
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
  function fit() {
    let left = Infinity,
      right = -Infinity,
      t = Infinity,
      b = -Infinity;
    for (const g of groups)
      for (const id of g.ids) {
        const x = g.x + tiles[id].x,
          y = g.y + tiles[id].y;
        left = Math.min(left, x);
        right = Math.max(right, x + w);
        t = Math.min(t, y);
        b = Math.max(b, y + h);
      }
    scale =
      0.94 *
      Math.min(
        base.width / (right - left + 2 * pad),
        (base.height - 70 * ratio) / (b - t + 2 * pad),
      );
    ox = (base.width - (left + right) * scale) / 2;
    oy = (base.height - 70 * ratio - (t + b) * scale) / 2;
    request();
  }
  function zoom(f: number, x = base.width / 2, y = base.height / 2) {
    if (prev) return;
    if (
      (scale * u > 800 * ratio && f > 1) ||
      (scale * Math.max(image.width, image.height) < 120 && f < 1)
    )
      return;
    ox = x + (ox - x) * f;
    oy = y + (oy - y) * f;
    scale *= f;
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
      drag = groups.findLast((g) =>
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
    } else {
      ox += dx;
      oy += dy;
    }
    request();
  };
  function finish() {
    prev = undefined;
    if (!drag) return;
    const a = drag;
    drag = undefined;
    groups.splice(groups.indexOf(a), 1);
    let snapped = false;
    // Only true neighbours can join. Grow the queue as groups merge.
    for (const id of a.ids)
      for (const n of tiles[id].neighbors) {
        const b = owner[n];
        if (!b || b === a || Math.hypot(a.x - b.x, a.y - b.y) > u * 0.24)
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
    groups.push(a);
    render(top, []);
    request();
    update(groups);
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
  update(groups);
  return {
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
