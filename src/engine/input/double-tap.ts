import type { Group } from "../board/workspace";
import type { Point } from "../camera/camera";

// Independent of the drag/scroll and long-press thresholds, in CSS pixels.
export const rotationTapSlop = 4;

export type RotationGesture = "single" | "double";
export function validRotationGesture(value: unknown): RotationGesture {
  return value === "double" ? "double" : "single";
}

export function doubleTap() {
  let previous:
    | {
        group: Group;
        point: Point;
        time: number;
        pointerType: string;
        surface: string;
      }
    | undefined;
  return {
    clear() {
      previous = undefined;
    },
    tap(
      group: Group,
      point: Point,
      time: number,
      pointerType: string,
      surface: string,
    ) {
      const match =
        previous &&
        previous.group === group &&
        previous.pointerType === pointerType &&
        previous.surface === surface &&
        time >= previous.time &&
        time - previous.time <= 340 &&
        Math.hypot(point.x - previous.point.x, point.y - previous.point.y) <=
          24;
      previous = match
        ? undefined
        : { group, point, time, pointerType, surface };
      return !!match;
    },
  };
}
