import type { Point } from "../camera/camera";
import type { Group } from "./workspace";

export const turn = Math.PI / 2;
export const angleOf = (group: Group) => group.angle ?? 0;
export function normalizeAngle(angle: number) {
  const full = 2 * Math.PI;
  return ((angle % full) + full) % full;
}
export function nextAngle(angle: number) {
  return ((Math.floor(normalizeAngle(angle) / turn + 1e-10) + 1) % 4) * turn;
}
export function rotatePoint(x: number, y: number, angle: number): Point {
  if (!angle) return { x, y };
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: c * x - s * y, y: s * x + c * y };
}
export function worldPoint(group: Group, x: number, y: number): Point {
  const p = rotatePoint(x, y, angleOf(group));
  return { x: p.x + group.x, y: p.y + group.y };
}
export function imagePoint(group: Group, x: number, y: number): Point {
  return rotatePoint(x - group.x, y - group.y, -angleOf(group));
}
export function rotateAround(group: Group, center: Point, angle: number) {
  const before = worldPoint(group, center.x, center.y);
  const after = rotatePoint(center.x, center.y, angle);
  group.x = before.x - after.x;
  group.y = before.y - after.y;
  group.angle = angle;
}
export function worldRect(
  group: Group,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const angle = angleOf(group);
  if (!angle) return { x: x + group.x, y: y + group.y, width, height };
  const p = worldPoint(group, x + width / 2, y + height / 2);
  const c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle));
  const w = width * c + height * s,
    h = width * s + height * c;
  return { x: p.x - w / 2, y: p.y - h / 2, width: w, height: h };
}
export function groupBounds(
  group: Group,
  cols: number,
  w: number,
  h: number,
  marginX = 0,
  marginY = marginX,
) {
  const result = {
    left: Infinity,
    top: Infinity,
    right: -Infinity,
    bottom: -Infinity,
  };
  for (const id of group.ids) {
    const x = (id % cols) * w,
      y = Math.floor(id / cols) * h;
    if (!angleOf(group)) {
      result.left = Math.min(result.left, group.x + x - marginX);
      result.top = Math.min(result.top, group.y + y - marginY);
      result.right = Math.max(result.right, group.x + x + w + marginX);
      result.bottom = Math.max(result.bottom, group.y + y + h + marginY);
    } else {
      const rect = worldRect(
        group,
        x - marginX,
        y - marginY,
        w + 2 * marginX,
        h + 2 * marginY,
      );
      result.left = Math.min(result.left, rect.x);
      result.top = Math.min(result.top, rect.y);
      result.right = Math.max(result.right, rect.x + rect.width);
      result.bottom = Math.max(result.bottom, rect.y + rect.height);
    }
  }
  return result;
}
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource,
  group: Group,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  if (!angleOf(group)) {
    ctx.drawImage(sprite, x + group.x, y + group.y, width, height);
    return;
  }
  ctx.save();
  ctx.translate(group.x, group.y);
  ctx.rotate(angleOf(group));
  ctx.drawImage(sprite, x, y, width, height);
  ctx.restore();
}
export function drawCentered(
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource,
  angle: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  if (!angle) {
    ctx.drawImage(sprite, x, y, width, height);
    return;
  }
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate(angle);
  ctx.drawImage(sprite, -width / 2, -height / 2, width, height);
  ctx.restore();
}
