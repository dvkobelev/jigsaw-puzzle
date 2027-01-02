import {
  rotationDuration,
  rotationFadeOut,
  rotationFadeIn,
  rotationLightOpacity,
} from "./rendering/rotation-light";
import {
  doubleTap,
  rotationTapSlop,
  validRotationGesture,
  type RotationGesture,
} from "./input/double-tap";
import {
  angleOf,
  nextAngle,
  rotateAround,
  rotatePoint,
  worldPoint,
  worldRect,
  drawSprite,
  drawCentered,
  normalizeAngle,
} from "./board/pose";
import { puzzleSolved } from "./board/progress";
import { shuffleInPlace } from "../shared/shuffle";
import { overviewRaster, overviewMinimumPieces } from "./rendering/overview";
import {
  createPieceEffect,
  effectRaster,
  effectLayerBudget,
  createCoverageTest,
  overlappingPieces,
  validOverlapEffect,
  type OverlapEffect,
} from "./rendering/piece-shadow";
import {
  alignToPhysicalPixel,
  transferDistance,
  transferScale,
  touchPocketLift,
  transferSettleDuration,
  inspectionHoldDuration,
  inspectionDuration,
  inspectionTarget,
  inspectionPose,
  inspectionDragPose,
  pocketReleaseDistance,
} from "./pocket/transfer";
import {
  rasterDimensions,
  validRasterQuality,
  validRasterTarget,
  validRasterBudget,
  type RasterInfo,
} from "./rendering/raster";
import {
  deviceRatio,
  renderRatio,
  validRenderQuality,
  watchDeviceRatio,
} from "./rendering/display";
import { cut, geometryPadding, type GeometryVersion } from "./geometry/cut";
import { bevel } from "./rendering/bevel";
import {
  connect,
  initializeAnchors,
  connectionWave,
  validSnapTolerance,
  validAngleTolerance,
} from "./board/assembly";
import {
  pickGroup,
  pickContours,
  validTouchTolerance,
  validMouseTolerance,
} from "./input/hit";
import { boardPalette, defaultBackground } from "./rendering/colors";
import {
  pocketSlot as slot,
  pocketLayout,
  pocketMetrics,
  validPocketSize,
  validPocketZoom,
  clampPocketScroll,
  reflowPocketScroll,
  firstPocketIndex,
  pocketScrollForIndex,
  pocketCell,
  pocketIndexAt,
  pocketInsertionIndex,
  isPocketDrop,
  pocketGestureAxes,
  pocketReleaseVelocity,
  pocketFlingStep,
  pocketVelocityWindow,
  type PocketScrollSample,
  pocketMotionAt,
  pocketMotionDuration,
  reflowPocketMotion,
  type PocketMotion,
  type PocketLayout,
} from "./pocket/pocket";
import {
  createWorkspace,
  type Group,
  type WorkspaceMargins,
} from "./board/workspace";
import {
  assignBox,
  boxBounds,
  boxHoldDuration,
  boxLimit,
  boxTranslation,
  center,
  clampBox,
  contains,
  drawnBox,
  groupBounds,
  resizeBox,
  restoreBoxes,
  unionBounds,
  type BoxRect,
  type SortingBox,
} from "./board/boxes";
import {
  handlesFor,
  paintBox,
  paintHandle,
  pickBoxHandle,
  rectDamage,
  screenBox,
} from "./board/box-rendering";
import {
  resizeCamera,
  imageFitScale,
  workspaceFitScale,
  clampCameraToWorkspace,
  constrainResizedCamera,
  captureCameraView,
  restoreCameraView,
  sameCameraView,
  type CameraView,
  transformCamera,
  pinch,
  type Point,
  type Viewport,
} from "./camera/camera";
export type { Group } from "./board/workspace";
export type Picture = HTMLCanvasElement | ImageBitmap;
export function game(
  base: HTMLCanvasElement,
  top: HTMLCanvasElement,
  image: Picture,
  cols: number,
  rows: number,
  seed: number,
  saved: Group[] | undefined,
  update: (
    groups: Group[],
    frameComplete: boolean,
    edgesOnly: boolean,
    visiblePocketCount: number,
    workspaceMargins: WorkspaceMargins,
    pocketAnchor: number | undefined,
    boxes: SortingBox[],
  ) => void,
  initialEdgesOnly = false,
  background = defaultBackground,
  geometry: GeometryVersion = 4,
  options: {
    rotation?: boolean;
    rotationGesture?: RotationGesture;
    boxes?: SortingBox[];
    onBoxModeChange?: (active: boolean) => void;
    onBoxLimit?: (limit: number) => void;
    pocket?: HTMLCanvasElement;
    dragLayer?: HTMLCanvasElement;
    pocketArea?: HTMLElement;
    pocketEnabled?: boolean;
    pocketSize?: number;
    pocketZoom?: number;
    onPocketZoomChange?: (zoom: number) => void;
    renderQuality?: number;
    pixelAlignDrag?: boolean;
    rasterQuality?: number;
    rasterTarget?: number;
    rasterBudget?: number;
    onRasterInfo?: (info: RasterInfo) => void;
    onPocketPitch?: (pitch: number) => void;
    pocketAnchor?: number;
    onPocketAnchorChange?: (anchor: number | undefined) => void;
    cameraView?: CameraView;
    onCameraViewChange?: (view: CameraView) => void;
    onPocketSelectionLimit?: (limit: number) => void;
    touchTolerance?: number;
    mouseTolerance?: number;
    snapTolerance?: number;
    angleTolerance?: number;
    overlapEffect?: OverlapEffect;
  } = {},
) {
  const w = image.width / cols,
    h = image.height / rows,
    u = Math.min(w, h),
    margin = geometryPadding(geometry) * u,
    pad = Math.ceil(margin) + 2;
  const spriteWidth = Math.ceil(w + 2 * pad),
    spriteHeight = Math.ceil(h + 2 * pad);
  const shadowInset = Math.ceil(u * 0.18) + 2;
  const shadowWidth = spriteWidth + 2 * shadowInset;
  const shadowHeight = spriteHeight + 2 * shadowInset;
  const mobileRaster = matchMedia("(pointer: coarse)").matches;
  let renderQuality = validRenderQuality(options.renderQuality);
  let pixelAlignDrag = options.pixelAlignDrag === true;
  let rasterQuality = validRasterQuality(options.rasterQuality);
  let rasterTarget = validRasterTarget(options.rasterTarget);
  let rasterBudget = validRasterBudget(options.rasterBudget);
  const dimensions = () =>
    rasterDimensions(
      spriteWidth,
      spriteHeight,
      u,
      cols * rows,
      rasterQuality,
      mobileRaster,
      rasterBudget,
      rasterTarget,
    );
  let raster = dimensions();
  function paintSprite(
    {
      x,
      y,
      path,
      sprite,
    }: {
      x: number;
      y: number;
      path: Path2D;
      sprite: HTMLCanvasElement;
    },
    resolution: { width: number; height: number } = raster,
    angle = 0,
  ) {
    // Reuse the backing bitmap when only the direction of light changes.
    if (sprite.width !== resolution.width) sprite.width = resolution.width;
    if (sprite.height !== resolution.height) sprite.height = resolution.height;
    const ctx = sprite.getContext("2d")!;
    ctx.resetTransform();
    ctx.clearRect(0, 0, sprite.width, sprite.height);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.scale(sprite.width / spriteWidth, sprite.height / spriteHeight);
    ctx.translate(pad, pad);
    ctx.clip(path);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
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
    bevel(ctx, path, u, pad, geometry, spriteWidth, spriteHeight, angle);
    ctx.restore();
  }
  // Raster changes do not alter the geometry or the world-space tile size.
  const tiles = cut(cols, rows, w, h, seed, geometry).map(
    ({ x, y, path, bounds, radius }, i) => {
      const sprite = document.createElement("canvas");
      return {
        x,
        y,
        path,
        bounds,
        radius,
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
  const workspace = createWorkspace(
    width,
    height,
    cols,
    rows,
    margin,
    options.rotation,
  );
  const groups = saved ?? workspace.scatter();
  const pocket = options.pocket;
  const dragLayer = options.dragLayer;
  let pocketSize = validPocketSize(options.pocketSize);
  let pocketZoom = validPocketZoom(options.pocketZoom);
  let pocketEnabled = !!pocket && !!options.pocketEnabled;
  let touchTolerance = validTouchTolerance(options.touchTolerance);
  let mouseTolerance = validMouseTolerance(options.mouseTolerance);
  let snapTolerance = validSnapTolerance(options.snapTolerance);
  let angleTolerance = validAngleTolerance(options.angleTolerance);
  let overlapEffect = validOverlapEffect(options.overlapEffect);
  if (!saved && options.rotation)
    for (const group of groups) {
      const tile = tiles[group.ids[0]];
      rotateAround(
        group,
        { x: tile.x + w / 2, y: tile.y + h / 2 },
        Math.random() * Math.PI * 2,
      );
      group.locked = false;
    }
  initializeAnchors(groups, cols, rows);
  const canPocket = (g: Group) => !g.locked && g.ids.length === 1;
  // Old saves may have much larger viewport-derived bounds. Keep each
  // group intact and move only groups outside the new fixed workspace.
  for (const g of groups) {
    workspace.clamp(g);
    if (!pocketEnabled || !canPocket(g)) delete g.inPocket;
    else if (!saved) g.inPocket = true;
  }
  if (!saved && pocketEnabled) shuffleInPlace(groups);
  const boxes = restoreBoxes(options.boxes, groups, workspace);
  const groupCenter = (g: Group) => center(groupBounds(g, cols, w, h));
  const puzzleComplete = () =>
    puzzleSolved(groups, tiles.length, options.rotation);
  const neighbors = tiles.map((t) => t.neighbors);
  let palette = boardPalette(background);
  let frameComplete = workspace.frameComplete(groups);
  let edgesOnly = initialEdgesOnly && !frameComplete;
  const visible = (g: Group) => !edgesOnly || workspace.hasEdge(g);
  const onBoard = (g: Group) => !g.inPocket && (pocketEnabled || visible(g));
  let pocketDirty = true,
    pocketScroll = 0;
  let pocketFling: { velocity: number; last: number } | undefined;
  function stopPocketFling() {
    pocketFling = undefined;
  }
  let pocketItems: Group[] = [];
  let initialPocketAnchor = options.pocketAnchor;
  let notifiedPocketAnchor = options.pocketAnchor;
  let lastPocketLayout: PocketLayout | undefined;
  function getPocketAnchor() {
    if (!pocketItems.length) return undefined;
    if (!lastPocketLayout || initialPocketAnchor !== undefined) {
      return (
        pocketItems.find((g) => g.ids[0] === initialPocketAnchor)?.ids[0] ??
        pocketItems[0].ids[0]
      );
    }
    const scroll = clampPocketScroll(
      lastPocketLayout,
      pocketItems.length,
      pocketScroll,
    );
    return pocketItems[firstPocketIndex(lastPocketLayout, scroll)]?.ids[0];
  }
  function notifyPocketAnchor() {
    const anchor = getPocketAnchor();
    if (anchor !== notifiedPocketAnchor) {
      notifiedPocketAnchor = anchor;
      options.onPocketAnchorChange?.(anchor);
    }
  }
  let pocketMotion = new Map<Group, PocketMotion>();
  let pocketMotionStart = 0,
    pocketMotionRemaining = 0,
    pocketMotionExtent = 0;
  function clearPocketMotion() {
    pocketMotion.clear();
    pocketMotionRemaining = 0;
    pocketMotionExtent = 0;
  }
  function updatePocketMotionExtent(layout: PocketLayout) {
    pocketMotionExtent = 0;
    for (const motion of pocketMotion.values())
      pocketMotionExtent = Math.max(
        pocketMotionExtent,
        Math.abs(layout.vertical ? motion.y : motion.x),
      );
  }
  const maxShapeWidth = Math.max(
    ...tiles.map(({ bounds }) => bounds.right - bounds.left),
  );
  const maxShapeHeight = Math.max(
    ...tiles.map(({ bounds }) => bounds.bottom - bounds.top),
  );
  // The actual contour's control polygon fits inside this disk. Account for
  // the subpixel difference between the cell centre and padded sprite centre.
  const rotationDiameter = options.rotation
    ? 2 *
      (Math.max(...tiles.map(({ radius }) => radius)) +
        Math.hypot(
          spriteWidth / 2 - pad - w / 2,
          spriteHeight / 2 - pad - h / 2,
        ))
    : 0;
  const pocketSelectionLimit = 24;
  const pocketHoldSlop = 8;
  const pocketSelection = new Set<Group>();
  type PocketBatch = { others: Group[]; step: number };
  let pocketBatch: PocketBatch | undefined;
  let pocketSlotsReleased = false;
  let pocketGesture:
    | {
        id: number;
        time: number;
        start: Point;
        last: Point;
        mode: "pending" | "scroll" | "drag" | "select" | "inspect";
        canBatch: boolean;
        touch: boolean;
        stoppedFling: boolean;
        hold?: ReturnType<typeof setTimeout>;
        moved?: boolean;
        rotationMoved?: boolean;
        group?: Group;
        anchor?: Point;
        inspectPoint?: Point;
        samples?: PocketScrollSample[];
      }
    | undefined;
  let pocketPinch:
    | {
        points: Map<number, Point>;
        distance: number;
        zoom: number;
        anchor: number | undefined;
      }
    | undefined;
  let wheelZoom: { anchor: number | undefined; last: number } | undefined;

  function changePocketZoom(value: number, anchor = getPocketAnchor()) {
    stopInspection();
    const next = validPocketZoom(value);
    if (next === pocketZoom) return;
    stopPocketFling();
    clearPocketMotion();
    pocketZoom = next;
    initialPocketAnchor = anchor;
    options.onPocketZoomChange?.(next);
    requestPocket();
  }

  function togglePocketSelection(group: Group) {
    if (pocketSelection.has(group)) pocketSelection.delete(group);
    else if (pocketSelection.size < pocketSelectionLimit)
      pocketSelection.add(group);
    else options.onPocketSelectionLimit?.(pocketSelectionLimit);
    requestPocket();
  }
  function clearPocketSelection() {
    if (!pocketSelection.size) return;
    pocketSelection.clear();
    requestPocket();
  }
  function refreshPocket(animate = true) {
    for (const group of pocketSelection)
      if (!pocketEnabled || !group.inPocket || !visible(group))
        pocketSelection.delete(group);
    const next = pocketEnabled
      ? groups.filter(
          (g) =>
            g.inPocket &&
            visible(g) &&
            !(
              dragOrigin === "pocket" &&
              pocketSlotsReleased &&
              (g === drag || pocketBatch?.others.includes(g))
            ),
        )
      : [];
    const changed =
      next.length !== pocketItems.length ||
      next.some((group, i) => group !== pocketItems[i]);
    if (changed) {
      stopPocketFling();
      if (animate && !reducedMotion && lastPocketLayout && pocketEnabled) {
        const newScroll = clampPocketScroll(
          lastPocketLayout,
          next.length,
          pocketScroll,
        );
        pocketMotion = reflowPocketMotion(
          pocketItems,
          next,
          lastPocketLayout,
          pocketScroll,
          newScroll,
          pocketMotion,
          pocketMotionRemaining,
        );
        pocketScroll = newScroll;
        pocketMotionStart = performance.now();
        pocketMotionRemaining = 1;
        updatePocketMotionExtent(lastPocketLayout);
      } else clearPocketMotion();
    } else if (!animate) clearPocketMotion();
    pocketItems = next;
    if (changed || !animate) pocketDirty = true;
  }
  function report(animatePocket = true) {
    frameComplete = workspace.frameComplete(groups);
    if (frameComplete) edgesOnly = false;
    if (puzzleComplete()) {
      boxes.length = 0;
      setBoxMode(false);
      deleteBoxId = undefined;
    }
    refreshPocket(animatePocket);
    update(
      groups,
      frameComplete,
      edgesOnly,
      pocketItems.length,
      workspace.margins,
      getPocketAnchor(),
      boxes,
    );
  }
  const owner: Group[] = [];
  groups.forEach((g) => g.ids.forEach((id) => (owner[id] = g)));
  // Angles are known only after initial scatter / save restoration.
  for (let id = 0; id < tiles.length; id++)
    paintSprite(tiles[id], raster, owner[id]?.angle ?? 0);
  let scale = 1,
    ox = 0,
    oy = 0,
    drag: Group | undefined,
    dragStart: Point | undefined,
    dragOrigin: "board" | "pocket" | undefined,
    viewport: Viewport | undefined,
    ratio = renderRatio(renderQuality, deviceRatio()),
    frame = 0;
  let notifiedCameraView: CameraView | undefined;
  type TransferPose = Point & { scale: number };
  let inspection:
    | {
        group: Group;
        from: TransferPose;
        to: TransferPose;
        targetScale: number;
        start: number;
        returning: boolean;
        painted: boolean;
      }
    | undefined;
  let transfer:
    | {
        pointer: Point;
        anchor: Point;
        distance: number;
        touch?: boolean;
        inspected?: { from: TransferPose; pointer: Point; start: number };
      }
    | undefined;
  let settling:
    | {
        group: Group;
        from: TransferPose;
        to: TransferPose;
        start: number;
        batch?: PocketBatch;
      }
    | undefined;
  let transferPaint:
    | {
        group: Group;
        batch?: PocketBatch;
        scale: number;
        ratio: number;
        raster: RasterInfo;
        angle: number;
        fading: boolean;
      }
    | undefined;
  const taps = doubleTap();
  let rotationGesture = validRotationGesture(options.rotationGesture);
  let boardTap:
    { group: Group; point: Point; time: number; moved: boolean } | undefined;
  let rotationMotion:
    | {
        group: Group;
        from: Group;
        pivot: Point;
        delta: number;
        start: number;
        shape: ReturnType<typeof rotationShape>;
        pending: number[];
        readyAt?: number;
        lastFrame: number;
      }
    | undefined;
  function visualRotation(now: number): Group | undefined {
    if (!rotationMotion) return;
    const { group, from, pivot, delta, start } = rotationMotion;
    const t = Math.max(0, Math.min(1, (now - start) / rotationDuration));
    if (t >= 1)
      return rotationLightOpacity(now - start, rotationMotion.readyAt) === 1
        ? group
        : { ...group };
    const eased = 1 - (1 - t) ** 3;
    const visual = { ...from };
    rotateAround(visual, pivot, angleOf(from) + delta * eased);
    const end = { ...from };
    rotateAround(end, pivot, angleOf(group));
    visual.x += (group.x - end.x) * eased;
    visual.y += (group.y - end.y) * eased;
    return visual;
  }
  function rotationShape(group: Group) {
    const path = new Path2D();
    for (const id of group.ids) {
      const tile = tiles[id];
      path.addPath(tile.path, new DOMMatrix([1, 0, 0, 1, tile.x, tile.y]));
    }
    const bounds = groupBounds(
      { ...group, x: 0, y: 0, angle: 0 },
      cols,
      w,
      h,
      pad,
    );
    const x = Math.max(0, bounds.left),
      y = Math.max(0, bounds.top);
    return {
      path,
      x,
      y,
      width: Math.min(width, bounds.right) - x,
      height: Math.min(height, bounds.bottom) - y,
    };
  }
  function drawRotation(
    ctx: CanvasRenderingContext2D,
    visual: Group,
    now: number,
    board = false,
  ) {
    if (!rotationMotion) return;
    const { shape, start, readyAt } = rotationMotion;
    const opacity = rotationLightOpacity(now - start, readyAt);
    const alpha = ctx.globalAlpha;
    if (opacity < 1) {
      // Clip once to the complete silhouette, then sample the original photo.
      const { path, x, y, width, height } = shape;
      ctx.clip(path);
      if (width > 0 && height > 0)
        ctx.drawImage(image, x, y, width, height, x, y, width, height);
    }
    if (opacity > 0) {
      ctx.globalAlpha = alpha * opacity;
      for (const id of visual.ids) {
        const tile = tiles[id];
        const x = tile.x - pad,
          y = tile.y - pad;
        if (board) {
          const rect = worldRect(visual, x, y, spriteWidth, spriteHeight);
          if (!visibleSprite(rect.x, rect.y, top, rect.width, rect.height))
            continue;
        }
        ctx.drawImage(tile.sprite, x, y, spriteWidth, spriteHeight);
      }
      ctx.globalAlpha = alpha;
    }
  }
  function repaintRotation(ids: number[], angle: number, incremental = false) {
    const deadline = performance.now() + 2;
    let count = 0;
    while (ids.length) {
      paintSprite(tiles[ids.pop()!], raster, angle);
      if (incremental && (++count >= 32 || performance.now() >= deadline))
        break;
    }
  }
  function stopRotation() {
    if (!rotationMotion) return;
    const { group, pending } = rotationMotion;
    // Interruptions (including resize and a new gesture) must expose the final,
    // correctly lit sprites immediately.
    repaintRotation(pending, angleOf(group));
    rotationMotion = undefined;
    if (group.inPocket) requestPocket();
    else request();
  }
  function rotateOnTap(
    group: Group,
    e: PointerEvent,
    surface: "board" | "pocket",
  ) {
    if (
      rotationGesture === "single" ||
      taps.tap(
        group,
        { x: e.clientX, y: e.clientY },
        e.timeStamp,
        e.pointerType,
        surface,
      )
    )
      rotatePiece(group);
  }
  function rotatePiece(group: Group) {
    if (!options.rotation || group.locked) return;
    stopRotation();
    const from = { ...group, ids: group.ids.slice() };
    const pivot = center(
      groupBounds({ ...group, x: 0, y: 0, angle: 0 }, cols, w, h),
    );
    const angle = nextAngle(angleOf(group));
    const delta = normalizeAngle(angle - angleOf(group));
    rotateAround(group, pivot, angle);
    // The cached cast shadow uses the same fixed world-space light.
    for (const id of from.ids) releaseEffect(id);
    let joined = false;
    if (!group.inPocket) {
      workspace.clamp(group);
      // Reuse the normal drop path, including anchoring, merging and waves.
      drag = group;
      joined = finish(from);
    } else {
      report();
      requestPocket();
    }
    if (
      !joined &&
      !reducedMotion &&
      !group.locked &&
      group.ids.length === from.ids.length
    ) {
      rotationMotion = {
        group,
        from,
        pivot,
        delta,
        start: performance.now(),
        lastFrame: performance.now(),
        shape: rotationShape(from),
        pending: [...from.ids],
      };
      if (group.inPocket) requestPocket();
      else request();
    } else if (!joined && !puzzleComplete()) {
      repaintRotation([...from.ids], angleOf(group));
    }
  }
  let topDamage: Damage | undefined;
  let boxOverlayDamage: Damage[] = [];
  let boxMode = false;
  let deleteBoxId: string | undefined;
  type BoxGesture =
    | { kind: "create"; start: Point; rect?: BoxRect }
    | {
        kind: "move" | "resize" | "delete";
        start: Point;
        box: SortingBox;
        original: BoxRect;
        members: { group: Group; x: number; y: number }[];
        occupied: ReturnType<typeof boxBounds>;
        centers: Point[];
        moved: boolean;
        hold?: ReturnType<typeof setTimeout>;
      };
  let boxGesture: BoxGesture | undefined;
  function activeBox() {
    return boxGesture &&
      (boxGesture.kind === "move" || boxGesture.kind === "resize") &&
      boxGesture.moved
      ? boxGesture
      : undefined;
  }
  let baseDirty = true;
  let snapDamage: Damage | undefined;
  let overviewForCamera = false;
  const flashes = new Map<
    number,
    { start?: number; delay: number; intensity: number }
  >();
  const droppedEffects = new WeakSet<Group>();
  const { covered, release: releaseCoverage } = createCoverageTest();
  const effectSprites = new Map<number, HTMLCanvasElement>();
  const effectBudget = 4_000_000;
  let effectTextureBudget = effectLayerBudget(effectBudget, 0);
  let effectPixels = 0;
  let effectPieces: Set<number> | undefined;
  let paintedEffects: Set<number> | undefined;
  const effectFadeDuration = 150;
  type EffectFade = { start: number; from: number; to: number };
  const effectFades = new Map<number, EffectFade>();

  function fadeOpacity(fade: EffectFade, now: number) {
    const t = Math.max(0, Math.min(1, (now - fade.start) / effectFadeDuration));
    return fade.from + (fade.to - fade.from) * t * t * (3 - 2 * t);
  }
  function updateEffectFades(next: Set<number>, now: number) {
    if (paintedEffects === next) return;
    if (!reducedMotion && paintedEffects) {
      function fade(id: number, from: number, to: number) {
        const current = effectFades.get(id);
        if (current) from = fadeOpacity(current, now);
        if (from === to) effectFades.delete(id);
        else effectFades.set(id, { start: now, from, to });
      }
      for (const id of paintedEffects) if (!next.has(id)) fade(id, 1, 0);
      for (const id of next) if (!paintedEffects.has(id)) fade(id, 0, 1);
      for (const id of effectFades.keys()) {
        const group = owner[id];
        if (!droppedEffects.has(group) || !onBoard(group))
          effectFades.delete(id);
      }
    }
    paintedEffects = next;
  }

  function releaseEffect(key: number) {
    const cached = effectSprites.get(key);
    if (!cached) return;
    const canvas = cached;
    effectPixels -= canvas.width * canvas.height;
    canvas.width = canvas.height = 0;
    effectSprites.delete(key);
  }
  function effectSprite(
    id: number,
    requestedScale: number,
    pixelLimit = effectTextureBudget,
    navigating = false,
  ) {
    const cached = effectSprites.get(id);
    const target = effectRaster(
      shadowWidth,
      shadowHeight,
      requestedScale,
      pixelLimit,
    );
    const fits = cached && cached.width * cached.height <= pixelLimit;
    const sharp =
      fits && cached.width >= target.width && cached.height >= target.height;
    if (sharp || (navigating && fits)) {
      if (!sharp) scheduleOverviewRestore();
      effectSprites.delete(id);
      effectSprites.set(id, cached!);
      return cached!;
    }
    // Camera navigation may sample the old texture temporarily. Build an
    // inexpensive texture if it has not been painted before, and improve
    // it after the same idle interval used by the board overview.
    const sample = navigating
      ? effectRaster(
          shadowWidth,
          shadowHeight,
          requestedScale,
          Math.min(pixelLimit, 256 ** 2),
        )
      : target;
    if (sample.width < target.width || sample.height < target.height)
      scheduleOverviewRestore();
    releaseEffect(id);
    const pixels = sample.width * sample.height;
    for (const oldest of effectSprites.keys()) {
      if (effectPixels + pixels <= effectBudget) break;
      releaseEffect(oldest);
    }
    const canvas = createPieceEffect(
      tiles[id].path,
      shadowWidth,
      shadowHeight,
      pad + shadowInset,
      u,
      sample.scale,
      sample,
      angleOf(owner[id]),
    );
    effectSprites.set(id, canvas);
    effectPixels += pixels;
    return canvas;
  }
  const flashDuration = 420,
    waveDelay = 65;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Static pieces are composited incrementally between board edits. Camera-only changes
  // then draw one bitmap instead of hundreds of separate canvas textures.
  type OverviewPiece = {
    x: number;
    y: number;
    width: number;
    height: number;
    group: Group;
    localX: number;
    localY: number;
    spriteW: number;
    spriteH: number;
  } & ({ sprite: HTMLCanvasElement } | { effect: number });
  type OverviewPlan = {
    pieces: OverviewPiece[];
    left: number;
    top: number;
    width: number;
    height: number;
    raster: ReturnType<typeof overviewRaster>;
  };
  let overviewPlan: OverviewPlan | null | undefined;
  let overviewCanvas: HTMLCanvasElement | undefined;
  let overviewReady = false;
  let overviewBuildFrame = 0;
  let overviewBuilt = 0;
  let overviewRestore: ReturnType<typeof setTimeout> | undefined;
  function cancelOverviewRestore() {
    clearTimeout(overviewRestore);
    overviewRestore = undefined;
  }
  function scheduleOverviewRestore() {
    if (overviewRestore !== undefined) return;
    overviewRestore = setTimeout(() => {
      overviewRestore = undefined;
      baseDirty = true;
      overviewForCamera = false;
      request(false);
    }, 140);
  }
  function invalidateOverview() {
    effectPieces = undefined;
    cancelAnimationFrame(overviewBuildFrame);
    overviewBuildFrame = 0;
    cancelOverviewRestore();
    overviewPlan = undefined;
    overviewReady = false;
    overviewBuilt = 0;
  }
  function releaseOverview() {
    if (overviewCanvas) overviewCanvas.width = overviewCanvas.height = 0;
    overviewCanvas = undefined;
    invalidateOverview();
  }
  type Damage = { left: number; top: number; right: number; bottom: number };
  function visibleSprite(
    x: number,
    y: number,
    canvas: HTMLCanvasElement,
    sw = spriteWidth,
    sh = spriteHeight,
    damage?: Damage,
  ) {
    return !(
      x * scale + ox > (damage?.right ?? canvas.width) ||
      y * scale + oy > (damage?.bottom ?? canvas.height) ||
      (x + sw) * scale + ox < (damage?.left ?? 0) ||
      (y + sh) * scale + oy < (damage?.top ?? 0)
    );
  }
  function effectBounds(id: number, group = owner[id]) {
    const tile = tiles[id];
    return worldRect(
      group,
      tile.x - pad - shadowInset,
      tile.y - pad - shadowInset,
      shadowWidth,
      shadowHeight,
    );
  }
  function visibleEffect({
    x,
    y,
    width,
    height,
  }: ReturnType<typeof effectBounds>) {
    return visibleSprite(x, y, base, width, height);
  }
  function updateEffectTextureBudget() {
    // All visible shadows (and the lifted fading piece) must fit together.
    // Otherwise LRU repeatedly evicts textures used later in the same frame.
    const ids = new Set(effectPieces);
    for (const id of effectFades.keys()) ids.add(id);
    let count = 0;
    for (const id of ids)
      if (owner[id] === drag || visibleEffect(effectBounds(id))) count++;
    effectTextureBudget = effectLayerBudget(effectBudget, count);
  }
  function pieceDamage(
    ids: Iterable<number>,
    extent = 0,
    pose?: Group,
  ): Damage | undefined {
    const damage = { left: base.width, top: base.height, right: 0, bottom: 0 };
    for (const id of ids) {
      const { x, y, width, height } = effectBounds(id, pose);
      damage.left = Math.min(damage.left, Math.floor(x * scale + ox) - 1);
      damage.top = Math.min(damage.top, Math.floor(y * scale + oy) - 1);
      damage.right = Math.max(
        damage.right,
        Math.ceil((x + width + extent) * scale + ox) + 1,
      );
      damage.bottom = Math.max(
        damage.bottom,
        Math.ceil((y + height + extent) * scale + oy) + 1,
      );
    }
    damage.left = Math.max(0, damage.left);
    damage.top = Math.max(0, damage.top);
    damage.right = Math.min(base.width, damage.right);
    damage.bottom = Math.min(base.height, damage.bottom);
    if (damage.left < damage.right && damage.top < damage.bottom) return damage;
  }
  function effectDamage() {
    return pieceDamage(
      [...effectFades.keys()].filter((id) => owner[id] !== drag),
    );
  }
  function orderedGroups(list: Group[]) {
    return [...list.filter((g) => g.locked), ...list.filter((g) => !g.locked)];
  }
  // Prepare the next composition after the current scene has been painted.
  // Limit both the number of draws and CPU time per frame.
  function scheduleOverview() {
    if (
      overviewBuildFrame ||
      overviewReady ||
      overviewPlan === null ||
      tiles.length < overviewMinimumPieces ||
      drag ||
      settling ||
      activeBox() ||
      (rotationMotion && !rotationMotion.group.inPocket) ||
      effectFades.size
    )
      return;
    overviewBuildFrame = requestAnimationFrame(buildOverview);
  }
  function buildOverview() {
    overviewBuildFrame = 0;
    if (
      drag ||
      settling ||
      activeBox() ||
      (rotationMotion && !rotationMotion.group.inPocket) ||
      effectFades.size
    )
      return;
    if (overviewPlan === undefined) {
      const pieces: OverviewPiece[] = [];
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity;
      const ordered = orderedGroups(groups).filter(onBoard);
      function addPiece(piece: OverviewPiece) {
        pieces.push(piece);
        left = Math.min(left, piece.x);
        top = Math.min(top, piece.y);
        right = Math.max(right, piece.x + piece.width);
        bottom = Math.max(bottom, piece.y + piece.height);
      }
      let detailCount = 0;
      function addEffect(id: number) {
        if (effectPieces?.has(id))
          addPiece({
            effect: id,
            ...effectBounds(id),
            group: owner[id],
            localX: tiles[id].x - pad - shadowInset,
            localY: tiles[id].y - pad - shadowInset,
            spriteW: shadowWidth,
            spriteH: shadowHeight,
          });
      }
      for (const group of ordered) {
        if (overlapEffect === "shadow" && effectPieces?.size)
          for (const id of group.ids) addEffect(id);
        for (const id of group.ids) {
          const tile = tiles[id];
          addPiece({
            sprite: tile.sprite,
            group,
            localX: tile.x - pad,
            localY: tile.y - pad,
            spriteW: spriteWidth,
            spriteH: spriteHeight,
            ...worldRect(
              group,
              tile.x - pad,
              tile.y - pad,
              spriteWidth,
              spriteHeight,
            ),
          });
          detailCount++;
        }
      }
      const width = right - left,
        height = bottom - top;
      overviewPlan =
        detailCount >= overviewMinimumPieces &&
        !(groups.length === 1 && groups[0].ids.length === tiles.length)
          ? {
              pieces,
              left,
              top,
              width,
              height,
              raster: overviewRaster(
                width,
                height,
                Math.min(
                  raster.width / spriteWidth,
                  raster.height / spriteHeight,
                ),
                mobileRaster,
              ),
            }
          : null;
      if (!overviewPlan && overviewCanvas) {
        overviewCanvas.width = overviewCanvas.height = 0;
        overviewCanvas = undefined;
      }
    }
    const plan = overviewPlan;
    if (!plan) return;
    try {
      const canvas = (overviewCanvas ??= document.createElement("canvas"));
      if (!overviewBuilt) {
        canvas.width = plan.raster.width;
        canvas.height = plan.raster.height;
      }
      const cache = canvas.getContext("2d");
      if (!cache) throw new Error("Overview canvas unavailable");
      cache.setTransform(
        plan.raster.scaleX,
        0,
        0,
        plan.raster.scaleY,
        -plan.left * plan.raster.scaleX,
        -plan.top * plan.raster.scaleY,
      );
      cache.imageSmoothingEnabled = true;
      const deadline = performance.now() + 2;
      const limit = Math.min(overviewBuilt + 32, plan.pieces.length);
      do {
        const piece = plan.pieces[overviewBuilt++];
        drawSprite(
          cache,
          "sprite" in piece
            ? piece.sprite
            : effectSprite(
                piece.effect,
                Math.max(plan.raster.scaleX, plan.raster.scaleY),
                effectLayerBudget(effectBudget, 0),
              ),
          piece.group,
          piece.localX,
          piece.localY,
          piece.spriteW,
          piece.spriteH,
        );
      } while (overviewBuilt < limit && performance.now() < deadline);
      cache.resetTransform();
      overviewReady = overviewBuilt === plan.pieces.length;
      scheduleOverview();
    } catch {
      releaseOverview();
      overviewPlan = null;
    }
  }
  function drawOverview(ctx: CanvasRenderingContext2D) {
    const plan = overviewPlan;
    if (!plan || !overviewReady) return false;
    const sharpLimit = plan.raster.maxScale;
    // While navigating, keep the overview if individual rendering would
    // still require many draws. The visible count, rather than a fixed zoom
    // threshold, determines when switching to individual sprites is cheap.
    // Restore detailed textures after the camera stops.
    const preview = scale > sharpLimit;
    if (preview) {
      let count = 0;
      for (const piece of plan.pieces) {
        if (
          "sprite" in piece &&
          visibleSprite(piece.x, piece.y, base, piece.width, piece.height) &&
          ++count >= overviewMinimumPieces
        )
          break;
      }
      if (count < overviewMinimumPieces) return false;
    }
    try {
      if (preview) {
        // Crop to the viewport plus a one-source-pixel sampling margin.
        // Avoid drawing a huge scaled destination when zoomed in.
        const { scaleX, scaleY, width, height } = plan.raster;
        const x = Math.max(
          0,
          Math.floor((-ox / scale - plan.left) * scaleX) - 1,
        );
        const y = Math.max(
          0,
          Math.floor((-oy / scale - plan.top) * scaleY) - 1,
        );
        const right = Math.min(
          width,
          Math.ceil(((base.width - ox) / scale - plan.left) * scaleX) + 1,
        );
        const bottom = Math.min(
          height,
          Math.ceil(((base.height - oy) / scale - plan.top) * scaleY) + 1,
        );
        if (right <= x || bottom <= y) return false;
        ctx.drawImage(
          overviewCanvas!,
          x,
          y,
          right - x,
          bottom - y,
          plan.left + x / scaleX,
          plan.top + y / scaleY,
          (right - x) / scaleX,
          (bottom - y) / scaleY,
        );
        scheduleOverviewRestore();
      } else {
        ctx.drawImage(
          overviewCanvas!,
          plan.left,
          plan.top,
          plan.width,
          plan.height,
        );
      }
      return true;
    } catch {
      releaseOverview();
      overviewPlan = null;
      return false;
    }
  }
  function render(
    canvas: HTMLCanvasElement,
    list: Group[],
    now = performance.now(),
    damage?: Damage,
    clearCanvas = true,
  ) {
    const ctx = canvas.getContext("2d")!;
    const isBase = canvas === base;
    const left = damage?.left ?? 0,
      top = damage?.top ?? 0,
      clearWidth = (damage?.right ?? canvas.width) - left,
      clearHeight = (damage?.bottom ?? canvas.height) - top;
    ctx.resetTransform();
    if (clearCanvas) ctx.clearRect(left, top, clearWidth, clearHeight);
    if (isBase) {
      ctx.fillStyle = palette.surface;
      ctx.fillRect(left, top, clearWidth, clearHeight);
    }
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (isBase) {
      ctx.fillStyle = palette.field;
      ctx.fillRect(0, 0, width, height);
      for (const box of boxes)
        if (box !== activeBox()?.box)
          paintBox(ctx, screenBox(box, camera()), ratio);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
    }
    if (
      list.length === 1 &&
      !list[0].inPocket &&
      list[0].ids.length === tiles.length
    ) {
      drawSprite(ctx, image, list[0], 0, 0, width, height);
      ctx.resetTransform();
      return;
    }
    const effects = isBase ? effectPieces : undefined;
    if (isBase && overviewForCamera && !effectFades.size && drawOverview(ctx)) {
      ctx.resetTransform();
      return;
    }
    const ordered = isBase
      ? orderedGroups(list).filter(onBoard)
      : list.filter((group) => pocketEnabled || visible(group));
    const hasEffects = effects?.size || effectFades.size;
    function drawEffect(id: number, group: Group) {
      const fade = effectFades.get(id);
      const alpha = fade ? fadeOpacity(fade, now) : effects?.has(id) ? 1 : 0;
      if (!alpha) return;
      const { x, y, width, height } = effectBounds(id, group);
      if (!visibleSprite(x, y, canvas, width, height, damage)) return;
      ctx.globalAlpha = alpha;
      const rotated = !!angleOf(group);
      ctx.drawImage(
        effectSprite(
          id,
          scale,
          effectTextureBudget,
          isBase && overviewForCamera,
        ),
        tiles[id].x - pad - shadowInset + (rotated ? 0 : group.x),
        tiles[id].y - pad - shadowInset + (rotated ? 0 : group.y),
        shadowWidth,
        shadowHeight,
      );
      ctx.globalAlpha = 1;
    }
    for (const group of ordered) {
      if (!isBase && group === drag && pocketBatch) {
        for (let i = pocketBatch.others.length - 1; i >= 0; i--) {
          const offset = (i + 1) * pocketBatch.step;
          const center = spriteCenter(group);
          const x = center.x - spriteWidth / 2 + offset;
          const y = center.y - spriteHeight / 2 + offset;
          if (visibleSprite(x, y, canvas))
            drawCentered(
              ctx,
              tiles[pocketBatch.others[i].ids[0]].sprite,
              angleOf(pocketBatch.others[i]),
              x,
              y,
              spriteWidth,
              spriteHeight,
            );
        }
      }
      const angle = angleOf(group);
      // One transform per connected group, even when it contains hundreds of pieces.
      if (angle) {
        ctx.save();
        ctx.translate(group.x, group.y);
        ctx.rotate(angle);
      }
      if (hasEffects && overlapEffect === "shadow")
        for (const id of group.ids) drawEffect(id, group);
      for (const id of group.ids) {
        const t = tiles[id];
        if (!angle) {
          const x = t.x + group.x - pad,
            y = t.y + group.y - pad;
          if (!visibleSprite(x, y, canvas, spriteWidth, spriteHeight, damage))
            continue;
          ctx.drawImage(t.sprite, x, y, spriteWidth, spriteHeight);
        } else {
          const rect = worldRect(
            group,
            t.x - pad,
            t.y - pad,
            spriteWidth,
            spriteHeight,
          );
          if (
            !visibleSprite(
              rect.x,
              rect.y,
              canvas,
              rect.width,
              rect.height,
              damage,
            )
          )
            continue;
          ctx.drawImage(
            t.sprite,
            t.x - pad,
            t.y - pad,
            spriteWidth,
            spriteHeight,
          );
        }
      }
      if (angle) ctx.restore();
    }
    ctx.resetTransform();
  }
  function renderDamage(list: Group[], now: number, damage: Damage) {
    const ctx = base.getContext("2d")!;
    const clip = new Path2D();
    clip.rect(
      damage.left,
      damage.top,
      damage.right - damage.left,
      damage.bottom - damage.top,
    );
    ctx.save();
    ctx.clip(clip);
    render(base, list, now, damage);
    ctx.restore();
  }
  function baseGroups() {
    const moving = activeBox();
    return drag ||
      settling ||
      (rotationMotion && !rotationMotion.group.inPocket) ||
      moving?.kind === "move"
      ? groups.filter(
          (g) =>
            !(moving?.kind === "move" && g.boxId === moving.box.id) &&
            g !== drag &&
            g !== rotationMotion?.group &&
            g !== settling?.group &&
            !settling?.batch?.others.includes(g),
        )
      : groups;
  }
  function paint(now: number) {
    frame = 0;
    if (rotationMotion) {
      const motion = rotationMotion;
      const elapsed = now - motion.start;
      if (elapsed >= rotationFadeOut && motion.readyAt === undefined) {
        repaintRotation(motion.pending, angleOf(motion.group), true);
        if (!motion.pending.length) {
          // A backgrounded tab can jump several hundred milliseconds.
          // Avoid replaying an animation whose entire duration elapsed.
          motion.readyAt =
            now - motion.lastFrame > 250
              ? elapsed - rotationFadeIn
              : Math.max(rotationDuration - rotationFadeIn, elapsed);
        }
      }
      motion.lastFrame = now;
    }
    let rotated = visualRotation(now);
    if (rotationMotion && rotated === rotationMotion.group) {
      const inPocket = rotationMotion.group.inPocket;
      rotationMotion = undefined;
      rotated = undefined;
      if (inPocket) pocketDirty = true;
      else {
        baseDirty = true;
        overviewForCamera = false;
        invalidateOverview();
      }
    }
    if (rotationMotion) {
      if (rotationMotion.group.inPocket) pocketDirty = true;
      request(false);
    }
    if (settling && now >= settling.start + transferSettleDuration) {
      settling = undefined;
      baseDirty = true;
      overviewForCamera = false;
      invalidateOverview();
    }
    if (baseDirty) {
      cancelOverviewRestore();
      const list = baseGroups();
      if (overlapEffect !== "off") {
        effectPieces ??= overlappingPieces(
          orderedGroups(list).filter(onBoard),
          tiles,
          w,
          h,
          droppedEffects,
          covered,
        );
        updateEffectFades(effectPieces, now);
        updateEffectTextureBudget();
      }
      // A settled anchored group is unchanged outside the newly joined
      // pieces. If overlap effects changed, retain the conservative full draw.
      if (snapDamage && !effectPieces?.size && !effectFades.size)
        renderDamage(list, now, snapDamage);
      else render(base, list, now);
      snapDamage = undefined;
      baseDirty = false;
      overviewForCamera = false;
      scheduleOverview();
    } else if (effectFades.size) {
      const damage = effectDamage();
      if (damage) {
        // Keep unchanged pixels and paint the affected pieces in board order.
        renderDamage(baseGroups(), now, damage);
      }
    }
    // Erase only the pixels occupied by the previous overlay frame.
    // The full-size input canvas remains stationary for hit testing.
    if (topDamage) {
      const ctx = top.getContext("2d")!;
      ctx.resetTransform();
      ctx.clearRect(
        topDamage.left,
        topDamage.top,
        topDamage.right - topDamage.left,
        topDamage.bottom - topDamage.top,
      );
    }
    const overlay = top.getContext("2d")!;
    if (boxOverlayDamage.length) {
      overlay.resetTransform();
      for (const d of boxOverlayDamage)
        overlay.clearRect(d.left, d.top, d.right - d.left, d.bottom - d.top);
      boxOverlayDamage = [];
    }
    const moving = activeBox();
    const preview = boxGesture?.kind === "create" ? boxGesture.rect : undefined;
    if (moving || preview) {
      const r = screenBox(moving?.box ?? preview!, camera());
      paintBox(overlay, r, ratio, !!preview);
      const damage = rectDamage(r, 2 * ratio, viewSize());
      if (damage) boxOverlayDamage.push(damage);
      if (moving?.kind === "move") {
        const members = moving.members.map(({ group }) => group);
        render(top, members, now, undefined, false);
        const damage = pieceDamage(members.flatMap((g) => g.ids));
        if (damage) boxOverlayDamage.push(damage);
      }
    }
    const held =
      drag && !transfer
        ? drag
        : rotated && !rotated.inPocket
          ? rotated
          : undefined;
    const heldDamage =
      held &&
      pieceDamage(
        held.ids,
        pocketBatch ? pocketBatch.step * pocketBatch.others.length : 0,
        held,
      );
    const flashDamage = pieceDamage(flashes.keys());
    topDamage =
      heldDamage && flashDamage
        ? {
            left: Math.min(heldDamage.left, flashDamage.left),
            top: Math.min(heldDamage.top, flashDamage.top),
            right: Math.max(heldDamage.right, flashDamage.right),
            bottom: Math.max(heldDamage.bottom, flashDamage.bottom),
          }
        : heldDamage || flashDamage;
    if (held && rotationMotion && held === rotated) {
      overlay.setTransform(scale, 0, 0, scale, ox, oy);
      overlay.save();
      overlay.translate(held.x, held.y);
      overlay.rotate(angleOf(held));
      drawRotation(overlay, held, now, true);
      overlay.restore();
      overlay.resetTransform();
    } else if (held) render(top, [held], now, undefined, false);
    paintTransfer(now);
    if (effectFades.size) {
      for (const [id, fade] of effectFades)
        if (now >= fade.start + effectFadeDuration) effectFades.delete(id);
      if (effectFades.size) request(false);
      else scheduleOverview();
    }
    if (pocketDirty || pocketMotion.size) paintPocket(now);
    if (flashes.size) {
      const ctx = top.getContext("2d")!;
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      ctx.fillStyle = "#fff6d5";
      for (const [id, flash] of flashes) {
        // Start the wave on its first painted frame, not during the
        // pointer event before an expensive board redraw.
        flash.start ??= now + flash.delay;
        const elapsed = now - flash.start;
        if (elapsed >= flashDuration) {
          flashes.delete(id);
          continue;
        }
        if (elapsed < 0) continue;
        const t = tiles[id],
          g = owner[id];
        if (!onBoard(g)) continue;
        ctx.globalAlpha =
          0.32 * flash.intensity * Math.pow(1 - elapsed / flashDuration, 1.5);
        ctx.save();
        const origin = worldPoint(g, t.x, t.y);
        ctx.translate(origin.x, origin.y);
        if (angleOf(g)) ctx.rotate(angleOf(g));
        ctx.fill(t.path);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.resetTransform();
      if (flashes.size) request(false);
    }
    for (const box of boxes)
      for (const handle of handlesFor(
        box,
        camera(),
        ratio,
        box.id === deleteBoxId,
        viewSize(),
      )) {
        const damage = rectDamage(
          { x: handle.x, y: handle.y, width: 0, height: 0 },
          14 * ratio,
          viewSize(),
        );
        if (!damage) continue;
        paintHandle(overlay, handle, ratio);
        boxOverlayDamage.push(damage);
      }
  }
  function request(redrawBase = true) {
    if (redrawBase) {
      snapDamage = undefined;
      baseDirty = true;
      overviewForCamera = false;
      invalidateOverview();
    }
    if (!frame) frame = requestAnimationFrame(paint);
  }
  // Lifting or cancelling a piece does not edit the committed board.
  // Keep the overview available for a pinch that starts on a piece.
  function requestUnchangedScene() {
    snapDamage = undefined;
    effectPieces = undefined;
    baseDirty = true;
    overviewForCamera = false;
    request(false);
  }
  function requestCamera() {
    notifyCameraView();
    snapDamage = undefined;
    baseDirty = true;
    overviewForCamera = true;
    request(false);
  }
  function pocketRect() {
    return pocketEnabled ? pocket?.getBoundingClientRect() : undefined;
  }
  function pocketDropRect() {
    return pocketEnabled
      ? (options.pocketArea?.getBoundingClientRect() ?? pocketRect())
      : undefined;
  }
  function droppingInPocket(e: MouseEvent) {
    return isPocketDrop(
      pocket?.dataset.position === "right",
      pocketDropRect(),
      e.clientX,
      e.clientY,
    );
  }
  function inside(e: MouseEvent, rect: DOMRect | undefined) {
    return (
      !!rect &&
      rect.width > 0 &&
      rect.height > 0 &&
      e.clientX >= rect.left &&
      e.clientX < rect.left + rect.width &&
      e.clientY >= rect.top &&
      e.clientY < rect.top + rect.height
    );
  }
  function thumbnailMetrics(
    vertical: boolean,
    height: number,
    width = Infinity,
    zoom = pocketZoom,
  ) {
    return pocketMetrics(
      vertical,
      height,
      pocketSize,
      spriteWidth,
      spriteHeight,
      maxShapeWidth,
      maxShapeHeight,
      tiles.length,
      zoom,
      width,
      rotationDiameter,
    );
  }
  function reportPocketPitch() {
    // The width preference is measured in unzoomed columns; zooming changes
    // the number of visible columns, not the physical width of the pocket.
    options.onPocketPitch?.(
      thumbnailMetrics(true, Infinity, Infinity, 1).pitchX,
    );
  }
  function currentPocketLayout(rect = pocketRect()) {
    if (!rect?.width || !rect.height) return undefined;
    const vertical = pocket?.dataset.position === "right";
    const { thumbnailScale, pitchX, pitchY } = thumbnailMetrics(
      vertical,
      rect.height,
      rect.width,
    );
    const layout = {
      ...pocketLayout(
        vertical ? "right" : "bottom",
        rect.width,
        rect.height,
        pitchX,
        pitchY,
      ),
      thumbnailScale,
    };
    if (
      lastPocketLayout &&
      (lastPocketLayout.vertical !== layout.vertical ||
        lastPocketLayout.columns !== layout.columns ||
        lastPocketLayout.cellWidth !== layout.cellWidth ||
        lastPocketLayout.cellHeight !== layout.cellHeight ||
        lastPocketLayout.pitch !== layout.pitch ||
        lastPocketLayout.gridLeft !== layout.gridLeft ||
        lastPocketLayout.length !== layout.length)
    ) {
      clearPocketMotion();
      stopPocketFling();
    }
    if (initialPocketAnchor !== undefined) {
      pocketScroll = pocketScrollForIndex(
        layout,
        pocketItems.length,
        pocketItems.findIndex((g) => g.ids[0] === initialPocketAnchor),
      );
      initialPocketAnchor = undefined;
    } else {
      pocketScroll = lastPocketLayout
        ? reflowPocketScroll(
            lastPocketLayout,
            layout,
            pocketScroll,
            pocketItems.length,
          )
        : clampPocketScroll(layout, pocketItems.length, pocketScroll);
    }
    lastPocketLayout = layout;
    return layout;
  }
  function visualPocketCell(index: number, layout: PocketLayout) {
    const cell = pocketCell(layout, index, pocketScroll);
    const motion = pocketMotionAt(
      pocketMotion.get(pocketItems[index]),
      pocketMotionRemaining,
    );
    return { x: cell.x + motion.x, y: cell.y + motion.y, alpha: motion.alpha };
  }
  function pocketThumbnailPosition(
    group: Group,
    cell: Point,
    layout: PocketLayout,
    thumbnailScale: number,
  ) {
    const { bounds } = tiles[group.ids[0]];
    if (options.rotation)
      return {
        x: cell.x + layout.cellWidth / 2 - (spriteWidth * thumbnailScale) / 2,
        y: cell.y + layout.cellHeight / 2 - (spriteHeight * thumbnailScale) / 2,
      };
    return {
      x:
        cell.x +
        layout.cellWidth / 2 -
        (pad + (bounds.left + bounds.right) / 2) * thumbnailScale,
      y:
        cell.y +
        layout.cellHeight / 2 -
        (pad + (bounds.top + bounds.bottom) / 2) * thumbnailScale,
    };
  }
  // Keep the virtualized range during reflow as well. A moving cell can
  // only come from within the maximum remaining displacement of the view.
  function* visiblePocketCells(layout: PocketLayout, margin = 0) {
    const active = pocketMotion.size > 0;
    const extent = active ? pocketMotionExtent * pocketMotionRemaining : 0;
    const extra = active ? 1 : 0;
    const first =
      Math.max(
        0,
        Math.floor((pocketScroll - margin - extent) / layout.pitch) - extra,
      ) * layout.columns;
    const end = Math.min(
      pocketItems.length,
      (Math.ceil(
        (pocketScroll + layout.length + margin + extent) / layout.pitch,
      ) +
        extra) *
        layout.columns,
    );
    for (let i = first; i < end; i++) {
      const cell = visualPocketCell(i, layout);
      const along = layout.vertical ? cell.y : cell.x;
      if (along + layout.pitch < -margin || along > layout.length + margin)
        continue;
      yield { group: pocketItems[i], cell };
    }
  }
  function pickPocket(
    point: Point,
    rect: DOMRect,
    layout: PocketLayout & { thumbnailScale: number },
    touch: boolean,
  ) {
    const x = point.x - rect.left,
      y = point.y - rect.top;
    if (touch && !pocketMotion.size)
      return pocketItems[pocketIndexAt(layout, x, y, pocketScroll)];
    const thumbnailScale = layout.thumbnailScale;
    if (!pocket || !thumbnailScale) return undefined;
    const candidates = [];
    let nearest: Group | undefined;
    let nearestDistance = Infinity;
    // Use the same positions and stacking order as the last painted frame.
    for (const { group, cell } of [
      ...visiblePocketCells(layout, mouseTolerance),
    ].reverse()) {
      if (cell.alpha < 0.15) continue;
      if (
        touch &&
        x >= cell.x &&
        x < cell.x + layout.cellWidth &&
        y >= cell.y &&
        y < cell.y + layout.cellHeight
      ) {
        const distance = Math.hypot(
          x - cell.x - layout.cellWidth / 2,
          y - cell.y - layout.cellHeight / 2,
        );
        if (distance < nearestDistance) {
          nearest = group;
          nearestDistance = distance;
        }
      }
      const pos = pocketThumbnailPosition(group, cell, layout, thumbnailScale);
      const local = rotatePoint(
        (x - pos.x) / thumbnailScale - spriteWidth / 2,
        (y - pos.y) / thumbnailScale - spriteHeight / 2,
        -angleOf(group),
      );
      const px = local.x + spriteWidth / 2,
        py = local.y + spriteHeight / 2;
      if (
        px < -mouseTolerance / thumbnailScale ||
        py < -mouseTolerance / thumbnailScale ||
        px > spriteWidth + mouseTolerance / thumbnailScale ||
        py > spriteHeight + mouseTolerance / thumbnailScale
      )
        continue;
      candidates.push({
        group,
        path: tiles[group.ids[0]].path,
        x: px - pad,
        y: py - pad,
      });
    }
    const ctx = pocket.getContext("2d")!;
    ctx.resetTransform();
    return (
      pickContours(
        ctx,
        candidates,
        touch ? 0 : mouseTolerance / thumbnailScale,
      ) ?? nearest
    );
  }
  function paintPocket(now: number) {
    pocketDirty = false;
    const rect = pocketRect();
    const layout = currentPocketLayout(rect);
    if (!pocket || !rect || !layout) {
      clearPocketMotion();
      stopPocketFling();
      return;
    }
    if (pocketFling) {
      const elapsed = Math.max(0, now - pocketFling.last);
      // A suspended/backgrounded tab must not resume a stale fling.
      if (elapsed > 250) stopPocketFling();
      else {
        const step = pocketFlingStep(pocketFling.velocity, elapsed);
        const target = pocketScroll + step.delta;
        pocketScroll = clampPocketScroll(layout, pocketItems.length, target);
        if (!step.velocity || pocketScroll !== target) stopPocketFling();
        else pocketFling = { velocity: step.velocity, last: now };
      }
    }
    if (pocketMotion.size) {
      const t = Math.max(
        0,
        Math.min(1, (now - pocketMotionStart) / pocketMotionDuration),
      );
      pocketMotionRemaining = (1 - t) ** 3;
      if (t >= 1) clearPocketMotion();
    }
    const pw = Math.max(1, Math.round(rect.width * ratio));
    const ph = Math.max(1, Math.round(rect.height * ratio));
    if (pocket.width !== pw) pocket.width = pw;
    if (pocket.height !== ph) pocket.height = ph;
    const ctx = pocket.getContext("2d")!;
    ctx.resetTransform();
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(pw / rect.width, 0, 0, ph / rect.height, 0, 0);
    const thumbnailScale = layout.thumbnailScale;
    for (const { group, cell } of visiblePocketCells(layout)) {
      if (
        cell.alpha <= 0 ||
        (transfer && group === drag) ||
        inspection?.group === group ||
        pocketBatch?.others.includes(group)
      )
        continue;
      const tile = tiles[group.ids[0]];
      const pos = pocketThumbnailPosition(group, cell, layout, thumbnailScale);
      ctx.globalAlpha = cell.alpha * (group === drag ? 0.25 : 1);
      if (rotationMotion?.group === group) {
        const visual = visualRotation(now) ?? group;
        ctx.save();
        ctx.translate(
          pos.x + (spriteWidth * thumbnailScale) / 2,
          pos.y + (spriteHeight * thumbnailScale) / 2,
        );
        ctx.rotate(angleOf(visual));
        ctx.scale(thumbnailScale, thumbnailScale);
        ctx.translate(
          -tile.x + pad - spriteWidth / 2,
          -tile.y + pad - spriteHeight / 2,
        );
        drawRotation(ctx, visual, now);
        ctx.restore();
      } else {
        drawCentered(
          ctx,
          tile.sprite,
          angleOf(group),
          pos.x,
          pos.y,
          spriteWidth * thumbnailScale,
          spriteHeight * thumbnailScale,
        );
      }
      if (pocketSelection.has(group)) {
        ctx.strokeStyle = "#408e75";
        ctx.lineWidth = 2;
        ctx.strokeRect(
          cell.x + 2,
          cell.y + 2,
          layout.cellWidth - 4,
          layout.cellHeight - 4,
        );
      }
    }
    ctx.globalAlpha = 1;
    ctx.resetTransform();
    notifyPocketAnchor();
    if (pocketMotion.size || pocketFling) requestPocket();
  }
  function fieldDistance(point: Point) {
    const rect = pocketDropRect();
    if (!rect) return transferDistance;
    return pocket?.dataset.position === "right"
      ? rect.left - point.x
      : rect.top - point.y;
  }
  function spriteCenter(group: Group) {
    const tile = tiles[group.ids[0]];
    return worldPoint(
      group,
      tile.x - pad + spriteWidth / 2,
      tile.y - pad + spriteHeight / 2,
    );
  }
  function placeSpriteCenter(group: Group, x: number, y: number) {
    const tile = tiles[group.ids[0]];
    const p = rotatePoint(
      tile.x - pad + spriteWidth / 2,
      tile.y - pad + spriteHeight / 2,
      angleOf(group),
    );
    group.x = x - p.x;
    group.y = y - p.y;
  }
  function boardPose(group: Group): TransferPose {
    const rect = top.getBoundingClientRect();
    const css = rect.width / Math.max(1, base.width);
    const center = spriteCenter(group);
    return {
      x: rect.left + ((center.x - spriteWidth / 2) * scale + ox) * css,
      y: rect.top + ((center.y - spriteHeight / 2) * scale + oy) * css,
      scale: scale * css,
    };
  }
  function transferPointer(): Point {
    const { pointer, touch, distance } = transfer!;
    return {
      x: pointer.x,
      y:
        pointer.y -
        (touch
          ? transferScale(
              0,
              touchPocketLift,
              fieldDistance(pointer),
              reducedMotion ? 1 : distance,
            )
          : 0),
    };
  }
  function transferPose(now = performance.now()): TransferPose | undefined {
    if (!drag || !transfer) return undefined;
    const board = boardPose(drag);
    const rect = pocketRect();
    const distance = fieldDistance(transfer.pointer);
    const threshold = reducedMotion ? 1 : transfer.distance;
    let pose = board;
    if (rect && distance < threshold) {
      const thumbnail = thumbnailMetrics(
        pocket?.dataset.position === "right",
        rect.height,
        rect.width,
      ).thumbnailScale;
      const visualScale = transferScale(
        thumbnail,
        board.scale,
        distance,
        threshold,
      );
      const pointer = transferPointer();
      pose = {
        x: pointer.x - (transfer.anchor.x + pad) * visualScale,
        y: pointer.y - (transfer.anchor.y + pad) * visualScale,
        scale: visualScale,
      };
    }
    if (transfer.inspected) {
      const { from, pointer, start } = transfer.inspected;
      const bounds = dragLayer?.parentElement?.getBoundingClientRect();
      return inspectionDragPose(
        from,
        pointer,
        transfer.pointer,
        pose,
        reducedMotion ? 1 : (now - start) / inspectionDuration,
        bounds?.width && bounds.height
          ? { width: spriteWidth, height: spriteHeight, rect: bounds }
          : undefined,
      );
    }
    return pose;
  }
  function pocketPose(group: Group): TransferPose | undefined {
    const rect = pocketRect();
    const layout = currentPocketLayout(rect);
    const index = pocketItems.indexOf(group);
    if (!rect || !layout || index < 0) return;
    const pos = pocketThumbnailPosition(
      group,
      visualPocketCell(index, layout),
      layout,
      layout.thumbnailScale,
    );
    return {
      x: rect.left + pos.x,
      y: rect.top + pos.y,
      scale: layout.thumbnailScale,
    };
  }
  function startInspection(group: Group) {
    const from = pocketPose(group);
    const rect = dragLayer?.parentElement?.getBoundingClientRect();
    if (!from || !rect?.width || !rect.height) return false;
    const diameter = Math.hypot(spriteWidth, spriteHeight);
    const to = options.rotation
      ? (() => {
          const square = {
            x: from.x + ((spriteWidth - diameter) * from.scale) / 2,
            y: from.y + ((spriteHeight - diameter) * from.scale) / 2,
            scale: from.scale,
          };
          const target = inspectionTarget(square, diameter, diameter, rect);
          return {
            x: target.x + ((diameter - spriteWidth) * target.scale) / 2,
            y: target.y + ((diameter - spriteHeight) * target.scale) / 2,
            scale: target.scale,
          };
        })()
      : inspectionTarget(from, spriteWidth, spriteHeight, rect);
    inspection = {
      group,
      from,
      to,
      targetScale: to.scale,
      start: performance.now(),
      returning: false,
      painted: false,
    };
    requestPocket();
    return true;
  }
  function stopInspection() {
    if (!inspection) return;
    inspection = undefined;
    releaseTransferLayer();
    requestPocket();
  }
  function returnInspectedPiece(group: Group, from: TransferPose) {
    // Animate to the final cell while other pieces finish their own reflow.
    if (pocketMotion.delete(group) && lastPocketLayout)
      updatePocketMotionExtent(lastPocketLayout);
    const to = pocketPose(group);
    if (!to || reducedMotion) {
      stopInspection();
      return;
    }
    const targetScale = Math.max(from.scale, to.scale);
    // Keep an already prepared preview bitmap when possible.
    const reuse =
      inspection?.group === group && inspection.targetScale >= targetScale;
    inspection = {
      group,
      from,
      to,
      targetScale: reuse ? inspection!.targetScale : targetScale,
      start: performance.now(),
      returning: true,
      painted: !!reuse && !!inspection?.painted,
    };
    requestPocket();
  }
  function endInspection() {
    if (!inspection) return;
    returnInspectedPiece(
      inspection.group,
      inspectionPose(
        inspection.from,
        inspection.to,
        reducedMotion
          ? 1
          : (performance.now() - inspection.start) / inspectionDuration,
      ),
    );
  }
  function paintInspection(now: number) {
    if (!dragLayer || !inspection) return;
    const rect = dragLayer.parentElement?.getBoundingClientRect();
    if (!rect?.width || !rect.height) {
      stopInspection();
      return;
    }
    const handoff = transfer?.inspected;
    const t = reducedMotion
      ? 1
      : (now - (handoff?.start ?? inspection.start)) / inspectionDuration;
    if (t >= 1 && inspection.returning) {
      stopInspection();
      return;
    }
    const pose = handoff
      ? transferPose(now)!
      : inspectionPose(inspection.from, inspection.to, t);
    // A highly zoomed board may need more pixels than the inspection preview.
    if (handoff && drag && pose.scale > inspection.targetScale) {
      inspection.targetScale = boardPose(drag).scale;
      inspection.painted = false;
    }
    const targetScale = inspection.targetScale;
    // Render just this piece directly from the original image, once. Animate
    // the small layer by compositing instead of rebuilding a bitmap each frame.
    if (!inspection.painted) {
      const density = Math.min(
        deviceRatio(),
        2048 / (Math.max(spriteWidth, spriteHeight) * targetScale),
      );
      paintSprite(
        { ...tiles[inspection.group.ids[0]], sprite: dragLayer },
        {
          width: Math.max(1, Math.ceil(spriteWidth * targetScale * density)),
          height: Math.max(1, Math.ceil(spriteHeight * targetScale * density)),
        },
        angleOf(inspection.group),
      );
      dragLayer.style.width = `${spriteWidth * targetScale}px`;
      dragLayer.style.height = `${spriteHeight * targetScale}px`;
      dragLayer.style.transformOrigin = "0 0";
      inspection.painted = true;
    }
    const enlargement = pose.scale / targetScale;
    const x =
      handoff && pixelAlignDrag
        ? alignToPhysicalPixel(pose.x, deviceRatio())
        : pose.x;
    const y =
      handoff && pixelAlignDrag
        ? alignToPhysicalPixel(pose.y, deviceRatio())
        : pose.y;
    const angle = angleOf(inspection.group);
    const turn = angle
      ? ` translate(${(spriteWidth * targetScale) / 2}px, ${(spriteHeight * targetScale) / 2}px) rotate(${angle}rad) translate(${(-spriteWidth * targetScale) / 2}px, ${(-spriteHeight * targetScale) / 2}px)`
      : "";
    dragLayer.style.transform = `translate3d(${x - rect.left}px, ${y - rect.top}px, 0) scale(${enlargement})${turn}`;
    const shadow = handoff
      ? 0.28 *
        Math.min(
          1,
          Math.max(0, (handoff.from.scale / inspection.from.scale - 1) / 2),
        ) *
        (1 - Math.max(0, Math.min(1, t)))
      : 0.28 *
        Math.min(
          1,
          Math.max(
            0,
            (pose.scale / Math.min(inspection.from.scale, inspection.to.scale) -
              1) /
              2,
          ),
        );
    dragLayer.style.filter = shadow
      ? `drop-shadow(0 3px 6px rgba(0,0,0,${shadow}))`
      : "";
    if (t < 1) request(false);
  }
  function paintTransfer(now: number) {
    if (!dragLayer) return;
    if (inspection) {
      paintInspection(now);
      return;
    }
    let group = drag;
    let batch = pocketBatch;
    let pose = transferPose(now);
    if (settling && !pose) {
      group = settling.group;
      batch = settling.batch;
      const t =
        1 -
        (1 -
          Math.max(
            0,
            Math.min(1, (now - settling.start) / transferSettleDuration),
          )) **
          3;
      const { from, to } = settling;
      pose = {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        scale: from.scale + (to.scale - from.scale) * t,
      };
      request(false);
    }
    if (!group || !pose) {
      releaseTransferLayer();
      return;
    }
    const rect = dragLayer.parentElement?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const id = group.ids[0];
    const fading = transfer && effectFades.get(id);
    const rotated =
      options.rotation && (angleOf(group) || batch?.others.some(angleOf));
    const extra = rotated
      ? (Math.max(
          Math.hypot(spriteWidth, spriteHeight) - spriteWidth,
          Math.hypot(spriteWidth, spriteHeight) - spriteHeight,
        ) /
          2) *
        pose.scale
      : 0;
    const inset = (fading ? shadowInset * pose.scale : 0) + 1 + extra;
    const extent = (batch ? batch.step * batch.others.length : 0) * pose.scale;
    const width = Math.max(
      1,
      Math.ceil((spriteWidth * pose.scale + extent + 2 * inset) * ratio),
    );
    const height = Math.max(
      1,
      Math.ceil((spriteHeight * pose.scale + extent + 2 * inset) * ratio),
    );
    // Position the small bitmap independently of its pixels. At constant
    // scale, dragging requires only a compositor transform, not a canvas draw.
    let x = pose.x - inset;
    let y = pose.y - inset;
    if (pixelAlignDrag) {
      // Use physical display pixels, independently of the canvas quality cap.
      const dpr = deviceRatio();
      x = alignToPhysicalPixel(x, dpr);
      y = alignToPhysicalPixel(y, dpr);
    }
    dragLayer.style.transform = `translate3d(${x - rect.left}px, ${y - rect.top}px, 0)`;
    if (
      transferPaint?.group === group &&
      transferPaint.batch === batch &&
      transferPaint.scale === pose.scale &&
      transferPaint.ratio === ratio &&
      transferPaint.raster === raster &&
      transferPaint.angle === angleOf(group) &&
      !transferPaint.fading &&
      !fading
    )
      return;
    if (dragLayer.width !== width) dragLayer.width = width;
    dragLayer.style.width = `${width / ratio}px`;
    if (dragLayer.height !== height) dragLayer.height = height;
    dragLayer.style.height = `${height / ratio}px`;
    const ctx = dragLayer.getContext("2d")!;
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (batch)
      for (let i = batch.others.length - 1; i >= 0; i--) {
        const offset = (i + 1) * batch.step * pose.scale;
        drawCentered(
          ctx,
          tiles[batch.others[i].ids[0]].sprite,
          angleOf(batch.others[i]),
          inset + offset,
          inset + offset,
          spriteWidth * pose.scale,
          spriteHeight * pose.scale,
        );
      }
    function drawLiftEffect() {
      if (!fading || !pose || !transfer) return;
      const alpha =
        fadeOpacity(fading, now) *
        Math.max(
          0,
          Math.min(1, fieldDistance(transfer.pointer) / transfer.distance),
        );
      if (!alpha) return;
      ctx.globalAlpha = alpha;
      drawCentered(
        ctx,
        effectSprite(id, pose.scale * ratio),
        angleOf(group!),
        inset - shadowInset * pose.scale,
        inset - shadowInset * pose.scale,
        shadowWidth * pose.scale,
        shadowHeight * pose.scale,
      );
      ctx.globalAlpha = 1;
    }
    if (overlapEffect === "shadow") drawLiftEffect();
    drawCentered(
      ctx,
      tiles[id].sprite,
      angleOf(group),
      inset,
      inset,
      spriteWidth * pose.scale,
      spriteHeight * pose.scale,
    );
    ctx.resetTransform();
    transferPaint = {
      group,
      batch,
      scale: pose.scale,
      ratio,
      raster,
      angle: angleOf(group),
      fading: !!fading,
    };
  }
  function releaseTransferLayer() {
    if (!dragLayer) return;
    if (transferPaint || dragLayer.width || dragLayer.height) {
      dragLayer.width = dragLayer.height = 0;
      dragLayer.style.width = dragLayer.style.height = "0px";
      dragLayer.style.transform = "";
      dragLayer.style.transformOrigin = "";
      dragLayer.style.filter = "";
      transferPaint = undefined;
    }
  }
  function stopSettling() {
    if (!settling) return;
    settling = undefined;
    request();
  }
  function moveTransfer(e: PointerEvent) {
    if (!drag || !transfer) return;
    transfer.pointer = { x: e.clientX, y: e.clientY };
    const pointer = transferPointer();
    const at = localPoint({ clientX: pointer.x, clientY: pointer.y });
    placeSpriteCenter(
      drag,
      (at.x - ox) / scale - transfer.anchor.x - pad + spriteWidth / 2,
      (at.y - oy) / scale - transfer.anchor.y - pad + spriteHeight / 2,
    );
    clampPocketBatch(drag);
  }
  function clampPocketBatch(group: Group) {
    workspace.clamp(group);
    if (!pocketBatch) return;
    const tile = tiles[group.ids[0]];
    const extent = pocketBatch.step * pocketBatch.others.length;
    if (options.rotation) {
      const center = spriteCenter(group);
      const radius = Math.hypot(spriteWidth, spriteHeight) / 2;
      placeSpriteCenter(
        group,
        Math.min(center.x, workspace.right - radius - extent),
        Math.min(center.y, workspace.bottom - radius - extent),
      );
      return;
    }
    group.x = Math.min(
      group.x,
      workspace.right - (cols > 1 ? margin : 0) - w - tile.x - extent,
    );
    group.y = Math.min(
      group.y,
      workspace.bottom - (rows > 1 ? margin : 0) - h - tile.y - extent,
    );
  }
  function returnToPocket(e: PointerEvent) {
    if (!drag) return;
    const g = drag;
    const pose = transferPose();
    const inspected = !!transfer?.inspected;
    cancelDrag(false);
    droppedEffects.delete(g);
    delete g.boxId;
    g.inPocket = true;
    const rect = pocketRect();
    const layout = currentPocketLayout(rect);
    const candidates = pocketItems.filter((item) => item !== g);
    const insertion =
      rect && layout
        ? pocketInsertionIndex(
            layout,
            e.clientX - rect.left,
            e.clientY - rect.top,
            pocketScroll,
            candidates.length,
          )
        : candidates.length;
    groups.splice(groups.indexOf(g), 1);
    const next = candidates[insertion];
    groups.splice(next ? groups.indexOf(next) : groups.length, 0, g);
    report();
    // Hand the moving bitmap over to the animated cell at its current screen
    // position rather than fading it in at an unrelated location.
    if (inspected && pose && !reducedMotion) {
      // The inspected tile may be at board scale. Animate both size and
      // position to its new slot, not just the usual slot translation.
      returnInspectedPiece(g, pose);
    } else if (pose && rect && layout && !reducedMotion) {
      const index = pocketItems.indexOf(g);
      if (index >= 0) {
        const cell = pocketCell(layout, index, pocketScroll);
        const pos = pocketThumbnailPosition(
          g,
          cell,
          layout,
          layout.thumbnailScale,
        );
        if (!pocketMotion.size) {
          pocketMotionStart = performance.now();
          pocketMotionRemaining = 1;
        }
        // If a reflow was already running, rebase it on its painted positions.
        if (pocketMotionRemaining < 1) {
          for (const [item, motion] of pocketMotion)
            pocketMotion.set(
              item,
              pocketMotionAt(motion, pocketMotionRemaining),
            );
          pocketMotionStart = performance.now();
          pocketMotionRemaining = 1;
        }
        pocketMotion.set(g, {
          x: pose.x - rect.left - pos.x,
          y: pose.y - rect.top - pos.y,
          alpha: 1,
        });
        updatePocketMotionExtent(layout);
      }
    }
    requestPocket();
    request();
  }
  function requestPocket() {
    pocketDirty = true;
    request(false);
  }
  function scrollPocket(delta: number) {
    stopInspection();
    wheelZoom = undefined;
    stopPocketFling();
    const layout = currentPocketLayout();
    if (!layout) return;
    pocketScroll = clampPocketScroll(
      layout,
      pocketItems.length,
      pocketScroll + delta,
    );
    requestPocket();
  }
  const pointers = new Map<number, Point & { type: string }>();
  const camera = () => ({ scale, x: ox, y: oy });
  function getCameraView() {
    return viewport && captureCameraView(camera(), viewport);
  }
  function notifyCameraView() {
    const view = getCameraView();
    if (view && !sameCameraView(view, notifiedCameraView)) {
      notifiedCameraView = view;
      options.onCameraViewChange?.(view);
    }
  }
  function setCamera(next: ReturnType<typeof camera>) {
    ({ scale, x: ox, y: oy } = next);
  }
  const viewSize = () => ({ x: base.width, y: base.height });
  const fitScale = () => imageFitScale(width, height, viewSize());
  const minScale = () => workspaceFitScale(viewSize(), workspace);
  function clampCamera() {
    setCamera(clampCameraToWorkspace(camera(), viewSize(), workspace));
  }
  function fit() {
    cancelDrag();
    clearPointers();
    scale = Math.max(Number.EPSILON, fitScale(), minScale());
    ox = (base.width - width * scale) / 2;
    oy = (base.height - height * scale) / 2;
    notifyCameraView();
    request();
  }
  function boundedScale(factor: number) {
    return Math.max(
      minScale(),
      Math.min(Math.max(scale, fitScale(), (800 * ratio) / u), scale * factor),
    );
  }
  function zoom(factor: number, x = base.width / 2, y = base.height / 2) {
    if (pointers.size || pocketGesture || pocketPinch) return;
    stopInspection();
    stopPocketFling();
    stopSettling();
    const at = { x, y };
    setCamera(transformCamera(camera(), at, at, boundedScale(factor)));
    clampCamera();
    requestCamera();
  }
  function localPoint(e: Pick<MouseEvent, "clientX" | "clientY">): Point {
    const rect = top.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * base.width) / Math.max(1, rect.width),
      y: ((e.clientY - rect.top) * base.height) / Math.max(1, rect.height),
    };
  }
  top.oncontextmenu = (e) => e.preventDefault();
  top.onwheel = (e) => {
    taps.clear();
    e.preventDefault();
    const at = localPoint(e);
    zoom(Math.exp(-Math.sign(e.deltaY) * 0.18), at.x, at.y);
  };
  function setBoxMode(value: boolean) {
    if (boxMode === value) return;
    boxMode = value;
    top.dataset.boxMode = String(value);
    options.onBoxModeChange?.(value);
  }
  const toWorld = (point: Point) => ({
    x: (point.x - ox) / scale,
    y: (point.y - oy) / scale,
  });
  const minimumBox = () => (48 * ratio) / scale;
  function cancelBoxGesture() {
    const gesture = boxGesture;
    boxGesture = undefined;
    const wasArmed = deleteBoxId !== undefined;
    deleteBoxId = undefined;
    if (gesture && gesture.kind !== "create") {
      clearTimeout(gesture.hold);
      if (gesture.moved && gesture.kind !== "delete") {
        Object.assign(gesture.box, gesture.original);
        for (const { group, x, y } of gesture.members)
          Object.assign(group, { x, y });
        request();
        return;
      }
    }
    if (gesture || wasArmed) request(false);
  }
  function toggleBoxMode() {
    cancelDrag();
    clearPointers();
    if (boxMode) setBoxMode(false);
    else if (!puzzleComplete()) {
      if (boxes.length >= boxLimit) options.onBoxLimit?.(boxLimit);
      else setBoxMode(true);
    }
  }
  function startBoxGesture(point: Point) {
    if (boxMode) {
      boxGesture = { kind: "create", start: point };
      return true;
    }
    const handle = pickBoxHandle(
      boxes,
      point,
      camera(),
      ratio,
      deleteBoxId,
      viewSize(),
    );
    if (!handle || handle.kind !== "delete") {
      if (deleteBoxId) request(false);
      deleteBoxId = undefined;
    }
    if (!handle) return false;
    const { box, kind } = handle;
    const members = groups
      .filter((g) => g.boxId === box.id && !g.locked && !g.inPocket)
      .map((group) => ({ group, x: group.x, y: group.y }));
    let occupied = boxBounds(box);
    for (const { group } of members)
      occupied = unionBounds(
        occupied,
        groupBounds(
          group,
          cols,
          w,
          h,
          cols > 1 ? margin : 0,
          rows > 1 ? margin : 0,
        ),
      );
    const gesture: Extract<BoxGesture, { box: SortingBox }> = {
      kind,
      start: point,
      box,
      original: { x: box.x, y: box.y, width: box.width, height: box.height },
      members,
      occupied,
      centers: members.map(({ group }) => groupCenter(group)),
      moved: false,
    };
    boxGesture = gesture;
    if (kind === "move")
      gesture.hold = setTimeout(() => {
        if (boxGesture === gesture && !gesture.moved) {
          deleteBoxId = box.id;
          request(false);
        }
      }, boxHoldDuration);
    return true;
  }
  function moveBoxGesture(point: Point) {
    const gesture = boxGesture;
    if (!gesture) return;
    const dx = point.x - gesture.start.x,
      dy = point.y - gesture.start.y;
    if (gesture.kind === "create") {
      if (gesture.rect || Math.hypot(dx, dy) >= 6 * ratio) {
        gesture.rect = drawnBox(
          toWorld(gesture.start),
          toWorld(point),
          minimumBox(),
          workspace,
        );
        request(false);
      }
      return;
    }
    if (!gesture.moved && Math.hypot(dx, dy) < 6 * ratio) return;
    clearTimeout(gesture.hold);
    deleteBoxId = undefined;
    const first = !gesture.moved;
    gesture.moved = true;
    if (gesture.kind === "delete") {
      request(false);
      return;
    }
    const delta = { x: dx / scale, y: dy / scale };
    if (gesture.kind === "move") {
      const shift = boxTranslation(delta, gesture.occupied, workspace);
      gesture.box.x = gesture.original.x + shift.x;
      gesture.box.y = gesture.original.y + shift.y;
      for (const { group, x, y } of gesture.members) {
        group.x = x + shift.x;
        group.y = y + shift.y;
        if (first)
          for (const id of group.ids) {
            effectFades.delete(id);
            paintedEffects?.delete(id);
          }
      }
    } else
      Object.assign(
        gesture.box,
        resizeBox(
          gesture.original,
          delta,
          minimumBox(),
          workspace,
          gesture.centers,
        ),
      );
    request(first);
  }
  function finishBoxGesture(point: Point) {
    moveBoxGesture(point);
    const gesture = boxGesture;
    if (!gesture) return;
    boxGesture = undefined;
    if (gesture.kind === "create") {
      const at = toWorld(point);
      const v = viewSize();
      const bw = Math.min(w * 5, (v.x / scale) * 0.55),
        bh = Math.min(h * 4, (v.y / scale) * 0.55);
      const rect =
        gesture.rect ??
        clampBox(
          { x: at.x - bw / 2, y: at.y - bh / 2, width: bw, height: bh },
          workspace,
        );
      const box = { id: crypto.randomUUID(), ...rect };
      boxes.push(box);
      if (gesture.rect)
        for (const g of groups)
          if (
            onBoard(g) &&
            !g.locked &&
            !g.inPocket &&
            !g.boxId &&
            contains(box, groupCenter(g))
          )
            g.boxId = box.id;
      setBoxMode(false);
    } else {
      clearTimeout(gesture.hold);
      if (gesture.kind === "delete") {
        if (gesture.moved || deleteBoxId !== gesture.box.id) return;
        boxes.splice(boxes.indexOf(gesture.box), 1);
        for (const g of groups) if (g.boxId === gesture.box.id) delete g.boxId;
        deleteBoxId = undefined;
      } else if (!gesture.moved) return;
      else if (gesture.kind === "move") {
        // Keep the lifted contents above stationary groups after release,
        // preserving their relative stacking and the pocket's order.
        const members = gesture.members.map(({ group }) => group);
        const moved = new Set(members);
        groups.splice(
          0,
          groups.length,
          ...groups.filter((g) => !moved.has(g)),
          ...members,
        );
        for (const group of members) droppedEffects.add(group);
      }
    }
    report();
    request();
  }
  function cancelDrag(restorePocket = true) {
    cancelBoxGesture();
    stopSettling();
    if (!drag) return;
    const fromPocket = dragOrigin === "pocket";
    stopInspection();
    if (dragStart) {
      drag.x = dragStart.x;
      drag.y = dragStart.y;
    }
    drag = undefined;
    dragStart = undefined;
    dragOrigin = undefined;
    transfer = undefined;
    pocketBatch = undefined;
    pocketSlotsReleased = false;
    if (pocket) pocket.dataset.dropActive = "false";
    if (fromPocket && restorePocket) refreshPocket();
    requestPocket();
    requestUnchangedScene();
  }
  function clearPointers() {
    taps.clear();
    boardTap = undefined;
    stopRotation();
    cancelBoxGesture();
    stopInspection();
    stopPocketFling();
    const ids = [...pointers.keys()];
    pointers.clear();
    for (const id of ids)
      if (top.hasPointerCapture(id)) top.releasePointerCapture(id);
    const pinchPointers = [...(pocketPinch?.points.keys() ?? [])];
    pocketPinch = undefined;
    wheelZoom = undefined;
    for (const id of pinchPointers)
      if (pocket?.hasPointerCapture(id)) pocket.releasePointerCapture(id);
    const gesture = pocketGesture;
    clearTimeout(gesture?.hold);
    pocketGesture = undefined;
    if (gesture && pocket?.hasPointerCapture(gesture.id))
      pocket.releasePointerCapture(gesture.id);
  }
  top.onpointerdown = (e) => {
    if (!pocketGesture) stopInspection();
    if (e.pointerType === "touch") clearTimeout(pocketGesture?.hold);
    if (
      pocketGesture ||
      pocketPinch ||
      e.button > 1 ||
      pointers.size >= 2 ||
      pointers.has(e.pointerId)
    )
      return;
    if (
      pointers.size &&
      (e.pointerType !== "touch" ||
        [...pointers.values()].some((p) => p.type !== "touch"))
    )
      return;
    stopPocketFling();
    stopSettling();
    stopRotation();
    const point = localPoint(e);
    pointers.set(e.pointerId, { ...point, type: e.pointerType });
    top.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      // A second finger means navigation, never an accidental piece drop.
      taps.clear();
      boardTap = undefined;
      cancelDrag();
      return;
    }
    if (e.pointerType === "touch") clearPocketSelection();
    if (e.button === 0 && startBoxGesture(point)) {
      taps.clear();
      return;
    }
    const x = (point.x - ox) / scale,
      y = (point.y - oy) / scale;
    const ctx = top.getContext("2d")!;
    if (e.button === 0)
      drag = pickGroup(
        ctx,
        groups,
        tiles,
        onBoard,
        x,
        y,
        w,
        h,
        pad,
        ((e.pointerType === "touch" ? touchTolerance : mouseTolerance) *
          ratio) /
          scale,
      );
    if (options.rotation) {
      if (drag)
        boardTap = {
          group: drag,
          point: { x: e.clientX, y: e.clientY },
          time: e.timeStamp,
          moved: false,
        };
      else taps.clear();
    }
    if (drag) {
      dragStart = { x: drag.x, y: drag.y };
      dragOrigin = "board";
      if (dragLayer && pocketEnabled && canPocket(drag)) {
        const pointer = { x: e.clientX, y: e.clientY };
        transfer = {
          pointer,
          anchor: {
            x: x - spriteCenter(drag).x + spriteWidth / 2 - pad,
            y: y - spriteCenter(drag).y + spriteHeight / 2 - pad,
          },
          distance: Math.max(
            1,
            Math.min(transferDistance, fieldDistance(pointer)),
          ),
        };
      }
      requestUnchangedScene();
    }
  };
  top.onpointermove = (e) => {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const current = { ...localPoint(e), type: previous.type };
    if (
      boardTap &&
      Math.hypot(e.clientX - boardTap.point.x, e.clientY - boardTap.point.y) >
        rotationTapSlop
    ) {
      boardTap.moved = true;
      taps.clear();
    }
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
    } else if (boxGesture) {
      moveBoxGesture(current);
      pointers.set(e.pointerId, current);
      return;
    } else {
      const dx = current.x - previous.x,
        dy = current.y - previous.y;
      if (drag) {
        if (transfer) moveTransfer(e);
        else {
          drag.x += dx / scale;
          drag.y += dy / scale;
          workspace.clamp(drag);
        }
        if (pocket)
          pocket.dataset.dropActive = String(
            canPocket(drag) && droppingInPocket(e),
          );
      } else {
        ox += dx;
        oy += dy;
        clampCamera();
      }
    }
    pointers.set(e.pointerId, current);
    if (drag) request(false);
    else requestCamera();
  };
  function finish(rotationFrom?: Group): boolean {
    if (!drag) return false;
    const a = drag;
    const batch = pocketBatch;
    const from = transferPose();
    stopInspection();
    // Only the simple case is eligible for partial repaint: the existing
    // board has already been painted without the dragged piece, and there
    // is exactly one stationary anchored group. No other group may move.
    const fixedGroups =
      !baseDirty &&
      !batch &&
      !settling &&
      !edgesOnly &&
      !effectPieces?.size &&
      !effectFades.size
        ? groups.filter((g) => g.locked)
        : [];
    const fixed = fixedGroups.length === 1 ? fixedGroups[0] : undefined;
    const addedIds = fixed ? a.ids.slice() : undefined;
    transfer = undefined;
    drag = undefined;
    dragStart = undefined;
    dragOrigin = undefined;
    pocketBatch = undefined;
    pocketSlotsReleased = false;
    if (pocket) pocket.dataset.dropActive = "false";
    const placed = batch ? [...batch.others].reverse().concat(a) : [a];
    if (batch) {
      batch.others.forEach((group, index) => {
        const offset = (index + 1) * batch.step;
        const center = spriteCenter(a);
        placeSpriteCenter(group, center.x + offset, center.y + offset);
      });
    }
    for (const group of placed) {
      delete group.inPocket;
      if (boxes.length) assignBox(group, boxes, groupCenter(group));
      groups.splice(groups.indexOf(group), 1);
      droppedEffects.delete(group);
    }
    // Track original sprite angles only for groups whose orientation changes.
    // The animation handles a manual rotation that does not result in a join.
    const originalAngles = options.rotation
      ? new Map<number, number>()
      : undefined;
    if (rotationFrom)
      for (const id of rotationFrom.ids)
        originalAngles?.set(id, angleOf(rotationFrom));
    const joined =
      batch || a.boxId
        ? []
        : connect(
            a,
            groups,
            owner,
            neighbors,
            cols,
            rows,
            (u * snapTolerance) / 100,
            (g) => onBoard(g) && !g.boxId,
            originalAngles && {
              width: w,
              height: h,
              tolerance: (angleTolerance * Math.PI) / 180,
              onAngleChange: (group) => {
                for (const id of group.ids)
                  if (!originalAngles.has(id))
                    originalAngles.set(id, angleOf(group));
              },
            },
          );
    if (joined.length && originalAngles?.size) {
      const changed = [...originalAngles]
        .filter(([, angle]) => angle !== angleOf(a))
        .map(([id]) => id);
      for (const id of changed) releaseEffect(id);
      if (!a.locked || a.ids.length !== tiles.length)
        repaintRotation(changed, angleOf(a));
    }
    if (joined.length && !reducedMotion) {
      const now = performance.now();
      for (const { id, depth } of connectionWave(joined, a, neighbors)) {
        const next = { delay: depth * waveDelay, intensity: 2 ** -depth };
        const old = flashes.get(id);
        // Keep a stronger still-active flash rather than cutting it short.
        if (
          !old ||
          (old.start !== undefined && old.start + flashDuration <= now) ||
          next.intensity >= old.intensity
        )
          flashes.set(id, next);
      }
    }
    workspace.clamp(a);
    groups.push(...placed);
    if (from && a.ids.length === 1 && !a.locked && !reducedMotion) {
      const to = boardPose(a);
      if (
        Math.abs(to.scale - from.scale) * spriteWidth > 0.5 ||
        Math.hypot(to.x - from.x, to.y - from.y) > 0.5
      )
        settling = { group: a, from, to, batch, start: performance.now() };
    }
    report();
    request();
    // A final connection switches to the original image, so it still
    // needs a full repaint. Other merges may change stacking or position.
    if (
      fixed &&
      addedIds &&
      a.locked &&
      a.x === 0 &&
      a.y === 0 &&
      a.ids.length !== tiles.length &&
      a.ids.length === fixed.ids.length + addedIds.length &&
      owner[fixed.ids[0]] === a
    )
      snapDamage = pieceDamage(addedIds);
    if (!joined.length && !a.locked && onBoard(a)) {
      for (const group of placed) droppedEffects.add(group);
      if (overlapEffect === "off") return false;
      const overlaps = overlappingPieces(
        orderedGroups(groups).filter(onBoard),
        tiles,
        w,
        h,
        droppedEffects,
        covered,
      );
      for (const group of placed) {
        if (!group.ids.some((id) => overlaps.has(id)))
          droppedEffects.delete(group);
        if (settling) for (const id of group.ids) overlaps.delete(id);
      }
      effectPieces = overlaps;
    }
    return joined.length > 0;
  }
  top.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (top.hasPointerCapture(e.pointerId))
      top.releasePointerCapture(e.pointerId);
    if (!pointers.size) {
      if (boxGesture) {
        finishBoxGesture(localPoint(e));
        return;
      }
      const tap = boardTap;
      boardTap = undefined;
      if (
        options.rotation &&
        tap &&
        drag === tap.group &&
        !tap.moved &&
        e.timeStamp - tap.time <= 300 &&
        Math.hypot(e.clientX - tap.point.x, e.clientY - tap.point.y) <=
          rotationTapSlop
      ) {
        const group = drag;
        cancelDrag();
        rotateOnTap(group, e, "board");
        return;
      }
      taps.clear();
      if (transfer) moveTransfer(e);
      if (drag && droppingInPocket(e)) {
        if (canPocket(drag)) returnToPocket(e);
        else cancelDrag();
      } else finish();
    }
  };
  function cancelPointer(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    cancelDrag();
    clearPointers();
  }
  top.onpointercancel = top.onlostpointercapture = cancelPointer;
  function placePocketDrag(e: PointerEvent) {
    if (!drag) return;
    if (transfer) {
      moveTransfer(e);
      request(false);
      return;
    }
    const at = localPoint(e);
    placeSpriteCenter(
      drag,
      (at.x - ox) / scale - w / 2 - pad + spriteWidth / 2,
      (at.y - oy) / scale - h / 2 - pad + spriteHeight / 2,
    );
    clampPocketBatch(drag);
    request(false);
  }
  if (pocket) {
    pocket.oncontextmenu = (e) => e.preventDefault();
    pocket.onkeydown = (e) => {
      if (!pocketEnabled || pocketGesture || pocketPinch || pointers.size)
        return;
      if (e.key === "Escape" && pocketSelection.size) {
        e.preventDefault();
        clearPocketSelection();
        return;
      }
      const layout = currentPocketLayout();
      if (!layout) return;
      const page = Math.max(layout.pitch, layout.length - layout.pitch);
      const delta =
        e.key === (layout.vertical ? "ArrowUp" : "ArrowLeft")
          ? -layout.pitch
          : e.key === (layout.vertical ? "ArrowDown" : "ArrowRight")
            ? layout.pitch
            : e.key === "PageUp"
              ? -page
              : e.key === "PageDown"
                ? page
                : e.key === "Home"
                  ? -Infinity
                  : e.key === "End"
                    ? Infinity
                    : undefined;
      if (delta === undefined) return;
      e.preventDefault();
      scrollPocket(delta);
    };
    pocket.onwheel = (e) => {
      taps.clear();
      e.preventDefault();
      if (pocketEnabled && !pocketGesture && !pocketPinch && !pointers.size) {
        if (e.ctrlKey) {
          if (!e.deltaY) return;
          const now = performance.now();
          if (!wheelZoom || now - wheelZoom.last > 250)
            wheelZoom = { anchor: getPocketAnchor(), last: now };
          wheelZoom.last = now;
          stopSettling();
          changePocketZoom(
            pocketZoom * Math.exp(-Math.sign(e.deltaY) * 0.15),
            wheelZoom.anchor,
          );
          return;
        }
        const unit =
          e.deltaMode === 1
            ? 32
            : e.deltaMode === 2
              ? (currentPocketLayout()?.length ?? slot)
              : 1;
        scrollPocket(
          unit *
            (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY),
        );
      }
    };
    pocket.onpointerdown = (e) => {
      if (!pocketEnabled || pocketPinch || pointers.size || e.button !== 0)
        return;
      wheelZoom = undefined;
      stopRotation();
      if (pocketGesture) {
        const first = pocketGesture;
        if (
          !first.touch ||
          e.pointerType !== "touch" ||
          first.id === e.pointerId
        )
          return;
        clearTimeout(first.hold);
        taps.clear();
        cancelDrag();
        stopInspection();
        stopPocketFling();
        clearPocketMotion();
        const point = { x: e.clientX, y: e.clientY };
        pocketGesture = undefined;
        pocketPinch = {
          points: new Map([
            [first.id, first.last],
            [e.pointerId, point],
          ]),
          distance: Math.max(
            1,
            Math.hypot(point.x - first.last.x, point.y - first.last.y),
          ),
          zoom: pocketZoom,
          anchor: getPocketAnchor(),
        };
        pocket.setPointerCapture(e.pointerId);
        requestPocket();
        return;
      }
      stopInspection();
      // A tap that arrests coasting is not a rotation tap. Keep the
      // gesture otherwise usable for a new scroll, drag or inspection.
      const stoppedFling = !!pocketFling;
      stopPocketFling();
      if (stoppedFling) taps.clear();
      const rect = pocketRect();
      const layout = currentPocketLayout(rect);
      if (!rect || !layout) return;
      stopSettling();
      const point = { x: e.clientX, y: e.clientY };
      const touch = e.pointerType === "touch";
      const group = pickPocket(point, rect, layout, touch);
      const mouse = e.pointerType === "mouse";
      if (
        touch ||
        (mouse && !e.ctrlKey && (!group || !pocketSelection.has(group)))
      )
        clearPocketSelection();
      let anchor: Point | undefined;
      if (group && layout.thumbnailScale > 0) {
        const cell = visualPocketCell(pocketItems.indexOf(group), layout);
        const pos = pocketThumbnailPosition(
          group,
          cell,
          layout,
          layout.thumbnailScale,
        );
        anchor = {
          x: (point.x - rect.left - pos.x) / layout.thumbnailScale - pad,
          y: (point.y - rect.top - pos.y) / layout.thumbnailScale - pad,
        };
      }
      pocketGesture = {
        id: e.pointerId,
        time: e.timeStamp,
        start: point,
        last: point,
        mode: mouse && e.ctrlKey ? "select" : "pending",
        canBatch: mouse,
        touch,
        stoppedFling,
        group,
        anchor,
        samples:
          (touch || mouse) && !reducedMotion
            ? [{ scroll: pocketScroll, time: e.timeStamp }]
            : undefined,
      };
      if ((touch || (mouse && !e.ctrlKey)) && group && dragLayer) {
        const gesture = pocketGesture;
        gesture.hold = setTimeout(() => {
          if (
            pocketGesture !== gesture ||
            gesture.mode !== "pending" ||
            gesture.moved
          )
            return;
          if (startInspection(group)) {
            taps.clear();
            gesture.mode = "inspect";
            gesture.inspectPoint = gesture.last;
          }
        }, inspectionHoldDuration);
      }
      pocket.setPointerCapture(e.pointerId);
    };
    pocket.onpointermove = (e) => {
      if (pocketPinch) {
        const { points, distance, zoom, anchor } = pocketPinch;
        if (!points.has(e.pointerId) || points.size !== 2) return;
        points.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [a, b] = points.values();
        changePocketZoom(
          (zoom * Math.hypot(a.x - b.x, a.y - b.y)) / distance,
          anchor,
        );
        return;
      }
      const g = pocketGesture;
      if (!g || g.id !== e.pointerId || g.mode === "select") return;
      const inspecting = g.mode === "inspect";
      if (
        inspecting &&
        (!inspection ||
          !g.inspectPoint ||
          Math.hypot(
            e.clientX - g.inspectPoint.x,
            e.clientY - g.inspectPoint.y,
          ) <= 10)
      )
        return;
      const dx = e.clientX - g.start.x,
        dy = e.clientY - g.start.y;
      const distance = Math.hypot(dx, dy);
      // A small deliberate movement can cancel a rotation tap even
      // before it is large enough to start scrolling or dragging.
      if (options.rotation && !g.rotationMoved && distance > rotationTapSlop) {
        g.rotationMoved = true;
        taps.clear();
      }
      if (distance > (g.touch ? pocketHoldSlop : 6)) {
        clearTimeout(g.hold);
        g.moved = true;
        taps.clear();
      }
      const rect = pocketRect();
      const layout = currentPocketLayout(rect);
      if (!rect || !layout) return;
      const { along, outward } = pocketGestureAxes(layout.vertical, dx, dy);
      // If every visible piece fits, a parallel gesture can pick up a piece
      // too: there is no scroll movement to disambiguate from dragging.
      const canScroll =
        clampPocketScroll(layout, pocketItems.length, Infinity) > 0;
      const isTouch = e.pointerType === "touch";
      const exits =
        outward < -8 &&
        (layout.vertical ? e.clientX < rect.left : e.clientY < rect.top);
      const wantsDrag =
        g.group &&
        (inspecting ||
          (g.mode === "pending" &&
            (!canScroll
              ? distance > (isTouch ? pocketHoldSlop : 6)
              : isTouch
                ? outward < -8 && -outward >= Math.abs(along) * 0.7
                : outward < -6 && -outward >= Math.abs(along))) ||
          (g.mode !== "drag" && exits));
      if (wantsDrag) {
        clearTimeout(g.hold);
        g.mode = "drag";
        drag = g.group!;
        dragStart = { x: drag.x, y: drag.y };
        dragOrigin = "pocket";
        if (
          !inspecting &&
          g.canBatch &&
          pocketSelection.has(drag) &&
          pocketSelection.size > 1
        ) {
          const others = [...pocketSelection].filter((group) => group !== drag);
          const step = Math.min(
            u * 0.25,
            16 / boardPose(drag).scale,
            (workspace.right - workspace.left - w - 2 * margin) / others.length,
            (workspace.bottom - workspace.top - h - 2 * margin) / others.length,
          );
          pocketBatch = { others, step };
        }
        if (dragLayer && g.anchor)
          transfer = {
            pointer: { x: e.clientX, y: e.clientY },
            anchor: g.anchor,
            distance: transferDistance,
            touch: g.touch,
            inspected:
              inspecting && inspection && g.inspectPoint
                ? {
                    from: inspectionPose(
                      inspection.from,
                      inspection.to,
                      reducedMotion
                        ? 1
                        : (performance.now() - inspection.start) /
                            inspectionDuration,
                    ),
                    pointer: g.inspectPoint,
                    start: performance.now(),
                  }
                : undefined,
          };
        // Lift immediately but keep the original cells until the piece has
        // moved far enough. Membership is committed on release.
        pocketSlotsReleased = false;
        requestPocket();
      } else if (canScroll && g.mode === "pending" && Math.abs(along) > 8) {
        clearTimeout(g.hold);
        g.mode = "scroll";
      }
      if (g.mode === "drag") {
        if (!pocketSlotsReleased && drag) {
          const { bounds } = tiles[drag.ids[0]];
          if (
            distance >=
            pocketReleaseDistance(
              (bounds.right - bounds.left) * layout.thumbnailScale,
              (bounds.bottom - bounds.top) * layout.thumbnailScale,
            )
          ) {
            pocketSlotsReleased = true;
            refreshPocket();
            requestPocket();
          }
        }
        placePocketDrag(e);
      } else if (g.mode === "scroll")
        scrollPocket(
          layout.vertical ? g.last.y - e.clientY : g.last.x - e.clientX,
        );
      if (g.samples && g.mode !== "drag") {
        g.samples.push({ scroll: pocketScroll, time: e.timeStamp });
        while (
          g.samples.length > 2 &&
          g.samples[0].time < e.timeStamp - pocketVelocityWindow
        )
          g.samples.shift();
      }
      g.last = { x: e.clientX, y: e.clientY };
    };
    pocket.onpointerup = (e) => {
      if (pocketPinch) {
        if (!pocketPinch.points.delete(e.pointerId)) return;
        // The finger that remains after the pinch cannot drag, scroll or select.
        if (!pocketPinch.points.size) pocketPinch = undefined;
        if (pocket.hasPointerCapture(e.pointerId))
          pocket.releasePointerCapture(e.pointerId);
        return;
      }
      const g = pocketGesture;
      if (!g || g.id !== e.pointerId) return;
      clearTimeout(g.hold);
      pocketGesture = undefined;
      if (pocket.hasPointerCapture(e.pointerId))
        pocket.releasePointerCapture(e.pointerId);
      if (
        options.rotation &&
        !g.stoppedFling &&
        g.mode === "pending" &&
        g.group &&
        !g.moved &&
        !g.rotationMoved &&
        e.timeStamp - g.time <= 300 &&
        Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) <=
          rotationTapSlop
      ) {
        rotateOnTap(g.group, e, "pocket");
        return;
      }
      taps.clear();
      if (g.mode === "inspect") {
        endInspection();
      } else if (g.mode === "select") {
        if (
          !g.group ||
          Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) > 6
        )
          return;
        togglePocketSelection(g.group);
      } else if (dragOrigin === "pocket") {
        if (inside(e, top.getBoundingClientRect())) {
          placePocketDrag(e);
          finish();
        } else if (
          pocketSlotsReleased &&
          !pocketBatch &&
          transfer &&
          droppingInPocket(e)
        ) {
          moveTransfer(e);
          returnToPocket(e);
        } else if (transfer?.inspected && drag) {
          const group = drag;
          moveTransfer(e);
          const from = transferPose();
          cancelDrag();
          if (from && !reducedMotion) returnInspectedPiece(group, from);
        } else cancelDrag();
      } else if (g.mode === "scroll" && g.samples) {
        const velocity = pocketReleaseVelocity(g.samples, e.timeStamp);
        if (velocity) {
          pocketFling = { velocity, last: performance.now() };
          requestPocket();
        }
      }
    };
    pocket.onpointercancel = pocket.onlostpointercapture = (e) => {
      if (
        pocketGesture?.id !== e.pointerId &&
        !pocketPinch?.points.has(e.pointerId)
      )
        return;
      cancelDrag();
      clearPointers();
    };
  }
  function resize() {
    const nextRatio = renderRatio(renderQuality, deviceRatio());
    const rect = top.getBoundingClientRect();
    const next = {
      width: Math.round(rect.width * nextRatio),
      height: Math.round(rect.height * nextRatio),
      ratio: nextRatio,
    };
    if (!next.width || !next.height) return;
    requestPocket();
    if (
      viewport &&
      next.width === viewport.width &&
      next.height === viewport.height &&
      next.ratio === viewport.ratio
    )
      return;
    cancelDrag();
    // Increasing the bottom pocket changes the board height while the
    // fingers are captured by the pocket. Do not interrupt that pinch.
    if (!(
      pocketPinch &&
      viewport?.width === next.width &&
      viewport.ratio === next.ratio &&
      pocket?.dataset.position === "bottom"
    ))
      clearPointers();
    topDamage = undefined;
    boxOverlayDamage = [];
    for (const c of [base, top]) {
      c.width = next.width;
      c.height = next.height;
    }
    ratio = nextRatio;
    const previous = viewport;
    viewport = next;
    if (previous) {
      setCamera(
        constrainResizedCamera(
          resizeCamera(camera(), previous, next),
          viewSize(),
          workspace,
        ),
      );
      request();
    } else {
      const restored = restoreCameraView(options.cameraView, next, workspace);
      if (restored) {
        setCamera(restored);
        request();
      } else fit();
    }
    notifyCameraView();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(top);
  if (pocket) observer.observe(pocket);
  window.addEventListener("resize", resize);
  // A monitor change can update DPR without changing the CSS dimensions.
  const unwatchDpr = watchDeviceRatio(resize);
  options.onRasterInfo?.(raster);
  reportPocketPitch();
  report();
  function rebuildRaster() {
    const next = dimensions();
    if (next.width === raster.width && next.height === raster.height) {
      raster = next;
      options.onRasterInfo?.(raster);
      return;
    }
    rotationMotion = undefined;
    cancelDrag();
    clearPointers();
    releaseOverview();
    raster = next;
    // Reuse cached canvases, rather than holding two complete sprite sets.
    for (let id = 0; id < tiles.length; id++)
      paintSprite(tiles[id], raster, owner[id]?.angle ?? 0);
    options.onRasterInfo?.(raster);
    requestPocket();
    request();
  }
  return {
    setOverlapEffect(value: OverlapEffect) {
      const next = validOverlapEffect(value);
      if (next === overlapEffect) return;
      overlapEffect = next;
      paintedEffects = undefined;
      effectFades.clear();
      for (const key of effectSprites.keys()) releaseEffect(key);
      request();
    },
    setTouchTolerance(value: number) {
      touchTolerance = validTouchTolerance(value);
    },
    setMouseTolerance(value: number) {
      mouseTolerance = validMouseTolerance(value);
    },
    setSnapTolerance(value: number) {
      snapTolerance = validSnapTolerance(value);
    },
    setRotationGesture(value: RotationGesture) {
      const next = validRotationGesture(value);
      if (next === rotationGesture) return;
      rotationGesture = next;
      taps.clear();
    },
    setAngleTolerance(value: number) {
      angleTolerance = validAngleTolerance(value);
    },
    setPixelAlignDrag(value: boolean) {
      if (pixelAlignDrag === value) return;
      pixelAlignDrag = value;
      request(false);
    },
    setRenderQuality(value: number) {
      const next = validRenderQuality(value);
      if (next === renderQuality) return;
      renderQuality = next;
      resize();
    },
    setRasterQuality(value: number) {
      rasterQuality = validRasterQuality(value);
      rebuildRaster();
    },
    setRasterTarget(value: number) {
      rasterTarget = validRasterTarget(value);
      rebuildRaster();
    },
    setRasterBudget(value: number) {
      rasterBudget = validRasterBudget(value);
      rebuildRaster();
    },
    setPocketSize(value: number) {
      cancelDrag();
      clearPointers();
      pocketSize = validPocketSize(value);
      reportPocketPitch();
      requestPocket();
    },
    toggleBoxMode,
    getPocketAnchor,
    getCameraView,
    getPocketZoom: () => pocketZoom,
    prepareForUpdate() {
      cancelDrag();
      clearPointers();
      report();
    },
    setPocketEnabled(value: boolean) {
      cancelDrag();
      clearPointers();
      pocketEnabled = !!pocket && value;
      if (!pocketEnabled) {
        for (const group of groups) delete group.inPocket;
        pocketScroll = 0;
        initialPocketAnchor = undefined;
      }
      report(false);
      request();
    },
    collectPocket() {
      if (!pocketEnabled) return;
      cancelDrag();
      clearPointers();
      const collected = groups.filter(
        (group) => canPocket(group) && !group.inPocket && !group.boxId,
      );
      for (const group of collected) {
        group.inPocket = true;
        droppedEffects.delete(group);
      }
      const moved = new Set(collected);
      const remaining = groups.filter((group) => !moved.has(group));
      shuffleInPlace(collected);
      groups.splice(0, groups.length, ...remaining, ...collected);
      pocketScroll = 0;
      initialPocketAnchor = undefined;
      report(false);
      request();
    },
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
      // The final orientation is already saved; no need to finish lighting
      // work on canvases that are about to be released.
      rotationMotion = undefined;
      observer.disconnect();
      window.removeEventListener("resize", resize);
      unwatchDpr();
      clearPointers();
      cancelAnimationFrame(frame);
      releaseOverview();
      releaseCoverage();
      releaseTransferLayer();
      for (const { sprite } of tiles) sprite.width = sprite.height = 0;
      for (const key of effectSprites.keys()) releaseEffect(key);
      if (pocket) {
        pocket.oncontextmenu =
          pocket.onwheel =
          pocket.onpointerdown =
          pocket.onpointermove =
          pocket.onpointerup =
          pocket.onpointercancel =
          pocket.onlostpointercapture =
            null;
        pocket.onkeydown = null;
        pocket.width = pocket.height = 0;
        pocket.dataset.dropActive = "false";
      }
      delete top.dataset.boxMode;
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
