import type { Point, Camera } from "../camera/camera";
import type { BoxRect, SortingBox, Bounds } from "./boxes";

export type BoxHandle = "move" | "resize" | "delete";
export type Handle = Point & { box: SortingBox; kind: BoxHandle };
export function screenBox(rect: BoxRect, camera: Camera): BoxRect {
  return {
    x: camera.x + rect.x * camera.scale,
    y: camera.y + rect.y * camera.scale,
    width: rect.width * camera.scale,
    height: rect.height * camera.scale,
  };
}
export function handlesFor(
  box: SortingBox,
  camera: Camera,
  ratio: number,
  armed: boolean,
  viewport: Point,
): Handle[] {
  const r = screenBox(box, camera);
  const move = { box, kind: "move" as const, x: r.x, y: r.y };
  const resize = {
    box,
    kind: "resize" as const,
    x: r.x + r.width,
    y: r.y + r.height,
  };
  // Place the revealed delete action toward the visible part of the screen.
  const offset = 38 * ratio;
  const del = {
    box,
    kind: "delete" as const,
    x:
      move.x + offset < viewport.x - 12 * ratio
        ? move.x + offset
        : move.x - offset,
    y: move.y,
  };
  return armed ? [move, resize, del] : [move, resize];
}
export function pickBoxHandle(
  boxes: readonly SortingBox[],
  at: Point,
  camera: Camera,
  ratio: number,
  deleteId: string | undefined,
  viewport: Point,
): Handle | undefined {
  let nearest: Handle | undefined,
    distance = 20 * ratio;
  for (let i = boxes.length - 1; i >= 0; i--)
    for (const handle of handlesFor(
      boxes[i],
      camera,
      ratio,
      boxes[i].id === deleteId,
      viewport,
    ).reverse()) {
      const d = Math.hypot(at.x - handle.x, at.y - handle.y);
      if (d < distance) {
        nearest = handle;
        distance = d;
      }
    }
  return nearest;
}
export function paintBox(
  ctx: CanvasRenderingContext2D,
  r: BoxRect,
  ratio: number,
  preview = false,
) {
  ctx.resetTransform();
  ctx.fillStyle = preview ? "#39886a32" : "#65947c30";
  ctx.fillRect(r.x, r.y, r.width, r.height);
  ctx.strokeStyle = preview ? "#34785e" : "#658b79aa";
  ctx.lineWidth = ratio;
  ctx.strokeRect(r.x, r.y, r.width, r.height);
}
export function rectDamage(
  r: BoxRect,
  pad: number,
  viewport: Point,
): Bounds | undefined {
  const bounds = {
    left: Math.max(0, Math.floor(r.x - pad)),
    top: Math.max(0, Math.floor(r.y - pad)),
    right: Math.min(viewport.x, Math.ceil(r.x + r.width + pad)),
    bottom: Math.min(viewport.y, Math.ceil(r.y + r.height + pad)),
  };
  if (bounds.left < bounds.right && bounds.top < bounds.bottom) return bounds;
}
export function paintHandle(
  ctx: CanvasRenderingContext2D,
  handle: Handle,
  ratio: number,
) {
  ctx.save();
  ctx.setTransform(ratio, 0, 0, ratio, handle.x, handle.y);
  if (handle.kind === "resize") {
    // A thickened corner of the frame, without a separate button.
    ctx.strokeStyle = "#405e53ba";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const corner = new Path2D();
    corner.moveTo(-11, 0);
    corner.lineTo(0, 0);
    corner.lineTo(0, -11);
    ctx.stroke(corner);
    ctx.restore();
    return;
  }
  ctx.fillStyle = handle.kind === "delete" ? "#8d4c43" : "#405e53";
  const background = new Path2D();
  background.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill(background);
  ctx.strokeStyle = "#f3f8f4";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  const p = new Path2D();
  const line = (x: number, y: number, x2: number, y2: number) => {
    p.moveTo(x, y);
    p.lineTo(x2, y2);
  };
  if (handle.kind === "move") {
    line(-8, 0, 8, 0);
    line(0, -8, 0, 8);
    for (const s of [-1, 1]) {
      line(s * 8, 0, s * 4.5, -3);
      line(s * 8, 0, s * 4.5, 3);
      line(0, s * 8, -3, s * 4.5);
      line(0, s * 8, 3, s * 4.5);
    }
  } else {
    line(-6, -6, 6, -6);
    line(-3, -8, 3, -8);
    p.rect(-4, -3, 8, 10);
    line(-1, -1, -1, 4);
    line(1, -1, 1, 4);
  }
  ctx.stroke(p);
  ctx.restore();
}
