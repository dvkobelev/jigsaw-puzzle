export const transferDistance = 64;
export const touchPocketLift = 32;
export const transferSettleDuration = 120;

// Align the compositor layer's viewport position, not the stored piece position.
export function alignToPhysicalPixel(value: number, dpr: number) {
  return Math.round(value * dpr) / dpr;
}

export function transferScale(
  pocketScale: number,
  boardScale: number,
  fieldDistance: number,
  distance = transferDistance,
) {
  const t = Math.max(0, Math.min(1, fieldDistance / Math.max(1, distance)));
  // Smoothstep, with zero rate of change at both ends.
  const blend = t * t * (3 - 2 * t);
  return pocketScale + (boardScale - pocketScale) * blend;
}

export const inspectionHoldDuration = 700;
export const inspectionDuration = 220;

// Keep the cell reserved until the piece has substantially left its position.
export function pocketReleaseDistance(width: number, height: number) {
  return Math.max(8, Math.min(width, height) * 0.65);
}

type Pose = { x: number; y: number; scale: number };

export function inspectionTarget(
  from: Pose,
  width: number,
  height: number,
  rect: { left: number; top: number; width: number; height: number },
): Pose {
  const margin = Math.min(8, rect.width / 4, rect.height / 4);
  const scale = Math.min(
    from.scale * 3,
    (rect.width - 2 * margin) / width,
    (rect.height - 2 * margin) / height,
  );
  return clampInspectionPose(
    {
      scale,
      x: from.x + (width * (from.scale - scale)) / 2,
      y: from.y + (height * (from.scale - scale)) / 2,
    },
    width,
    height,
    rect,
  );
}

export function clampInspectionPose(
  pose: Pose,
  width: number,
  height: number,
  rect: { left: number; top: number; width: number; height: number },
): Pose {
  const margin = Math.min(8, rect.width / 4, rect.height / 4);
  return {
    ...pose,
    x: Math.max(
      rect.left + margin,
      Math.min(rect.left + rect.width - margin - width * pose.scale, pose.x),
    ),
    y: Math.max(
      rect.top + margin,
      Math.min(rect.top + rect.height - margin - height * pose.scale, pose.y),
    ),
  };
}

export function inspectionPose(from: Pose, to: Pose, progress: number): Pose {
  const t = Math.max(0, Math.min(1, progress));
  const blend = t * t * (3 - 2 * t);
  return {
    x: from.x + (to.x - from.x) * blend,
    y: from.y + (to.y - from.y) * blend,
    scale: from.scale + (to.scale - from.scale) * blend,
  };
}

export function inspectionDragPose(
  from: Pose,
  origin: { x: number; y: number },
  pointer: { x: number; y: number },
  board: Pose,
  progress: number,
  bounds?: {
    width: number;
    height: number;
    rect: { left: number; top: number; width: number; height: number };
  },
): Pose {
  const translated = {
    ...from,
    x: from.x + pointer.x - origin.x,
    y: from.y + pointer.y - origin.y,
  };
  return inspectionPose(
    bounds
      ? clampInspectionPose(
          translated,
          bounds.width,
          bounds.height,
          bounds.rect,
        )
      : translated,
    board,
    progress,
  );
}
