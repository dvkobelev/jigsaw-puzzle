import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { useStore } from "jotai";
import { game, type Group, type Picture } from "../../engine/game";
import { sameCameraView } from "../../engine/camera/camera";
import { validPocketZoom } from "../../engine/pocket/pocket";
import type { SortingBox } from "../../engine/board/boxes";
import type { RasterInfo } from "../../engine/rendering/raster";
import {
  assemblyProgress,
  progressVersion,
  puzzleSolved,
} from "../../engine/board/progress";
import {
  saveParty,
  savePartyMetadata,
  type Party,
} from "../../library/storage/library";
import { bindGameSettings, readGameSettings } from "../settings/game-settings";
import { playClock } from "./play-time";

export type Session = Party & {
  image: Picture;
  surprise?: boolean;
  groups?: Group[];
  boxes?: SortingBox[];
  edgesOnly?: boolean;
};

export function useGameSession({
  session,
  setParties,
  lastSave,
  warn,
  onComplete,
}: {
  session?: Session;
  setParties: Dispatch<SetStateAction<Party[]>>;
  lastSave: RefObject<Promise<boolean>>;
  warn: (message: string) => void;
  onComplete: () => void;
}) {
  const store = useStore();
  const base = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const pocket = useRef<HTMLCanvasElement>(null);
  const pocketArea = useRef<HTMLDivElement>(null);
  const dragLayer = useRef<HTMLCanvasElement>(null);
  const board = useRef<ReturnType<typeof game> | null>(null);
  const [sidePitch, setSidePitch] = useState(76);
  const [zoomState, setZoomState] = useState<{
    session: Session;
    value: number;
  }>();
  const pocketZoom =
    zoomState?.session === session && zoomState
      ? zoomState.value
      : validPocketZoom(session?.pocketZoom);
  const [rasterInfo, setRasterInfo] = useState<RasterInfo>();
  const [result, setResult] = useState<Party>();
  const [pocketCount, setPocketCount] = useState(0);
  const [freeCount, setFreeCount] = useState(0);
  const [boxMode, setBoxMode] = useState(false);
  const [progress, count] = useState(0);
  const [edgesOnly, setEdgesOnly] = useState(false);
  const [frameComplete, setFrameComplete] = useState(false);
  const storageError = () => warn("Браузер не смог сохранить игру.");

  // A new engine is created only for a new/restarted session, not for settings changes.
  useEffect(() => {
    setBoxMode(false);
    if (!session) {
      setZoomState(undefined);
      return;
    }
    const initial = readGameSettings(store);
    const clock = playClock(session.elapsedMs);
    let latestParty: Party | undefined;
    let currentPocketZoom = validPocketZoom(session.pocketZoom);
    let currentCameraView = session.cameraView;
    let finished = false;
    let completionTimer: ReturnType<typeof setTimeout> | undefined;
    let metadataSaveTimer: ReturnType<typeof setTimeout> | undefined;
    const total = session.cols * session.rows;
    const previouslyFinished = puzzleSolved(
      session.groups ?? [],
      total,
      session.rotation,
    );
    // A legacy complete game has no timing data. For an unfinished one,
    // start measuring now and label the result as partial.
    const timePartial = session.timePartial ?? session.elapsedMs === undefined;
    function checkpoint() {
      clearTimeout(metadataSaveTimer);
      metadataSaveTimer = undefined;
      if (!latestParty) return;
      const elapsedMs = finished ? latestParty.elapsedMs : clock.read();
      const pocketAnchor = instance.getPocketAnchor();
      const pocketZoom = instance.getPocketZoom();
      if (
        latestParty.elapsedMs === elapsedMs &&
        latestParty.pocketAnchor === pocketAnchor &&
        latestParty.pocketZoom === pocketZoom &&
        sameCameraView(latestParty.cameraView, currentCameraView)
      )
        return;
      const party = {
        ...latestParty,
        elapsedMs,
        pocketAnchor,
        pocketZoom,
        cameraView: currentCameraView,
      };
      latestParty = party;
      setParties((items) =>
        items.map((item) => (item.id === party.id ? party : item)),
      );
      lastSave.current = savePartyMetadata(party).then(
        () => true,
        () => {
          storageError();
          return false;
        },
      );
    }
    function scheduleCheckpoint() {
      clearTimeout(metadataSaveTimer);
      metadataSaveTimer = setTimeout(checkpoint, 350);
    }
    function pause() {
      clock.pause();
      checkpoint();
    }
    function syncVisibility() {
      if (document.visibilityState === "visible" && !finished) clock.resume();
      else pause();
    }
    const instance = game(
      base.current!,
      top.current!,
      session.image,
      session.cols,
      session.rows,
      session.seed,
      session.groups,
      (
        groups,
        complete,
        filtered,
        visiblePocketCount,
        _workspace,
        pocketAnchor,
        boxes,
      ) => {
        clearTimeout(metadataSaveTimer);
        metadataSaveTimer = undefined;
        setFrameComplete(complete);
        setEdgesOnly(filtered);
        const progress = assemblyProgress(groups, total, session.rotation);
        count(progress);
        setPocketCount(visiblePocketCount);
        setFreeCount(
          groups.filter(
            (g) => !g.locked && !g.inPocket && !g.boxId && g.ids.length === 1,
          ).length,
        );
        const completedNow =
          puzzleSolved(groups, total, session.rotation) && !finished;
        if (completedNow) {
          clock.pause();
          finished = true;
        }
        const { id, imageId, cols, rows, seed, geometry } = session;
        const elapsedMs =
          previouslyFinished && session.elapsedMs === undefined
            ? undefined
            : clock.read();
        const party: Party = {
          id,
          imageId,
          cols,
          rows,
          seed,
          geometry,
          rotation: session.rotation,
          progress,
          progressVersion,
          elapsedMs,
          pocketAnchor,
          pocketZoom: currentPocketZoom,
          cameraView: currentCameraView,
          timePartial,
          updatedAt: Date.now(),
        };
        latestParty = party;
        setParties((items) => [
          party,
          ...items.filter((p) => p.id !== party.id),
        ]);
        lastSave.current = saveParty(party, {
          groups,
          edgesOnly: filtered,
          boxes,
        }).then(
          () => true,
          () => {
            storageError();
            return false;
          },
        );
        if (completedNow) {
          setResult(party);
          // Let the final connection animation finish before showing the result.
          completionTimer = setTimeout(
            onComplete,
            previouslyFinished ? 0 : 600,
          );
        }
      },
      session.edgesOnly,
      initial.background,
      session.geometry,
      {
        boxes: session.boxes,
        rotation: session.rotation,
        onBoxModeChange: setBoxMode,
        onBoxLimit: (limit) =>
          warn(`Можно создать не больше ${limit} коробок.`),
        pocket: pocket.current!,
        dragLayer: dragLayer.current!,
        pocketArea: pocketArea.current!,
        pocketEnabled: initial.pocketEnabled,
        pocketSize: initial.pocketSize,
        pocketZoom: currentPocketZoom,
        onPocketZoomChange: (value) => {
          currentPocketZoom = value;
          setZoomState({ session, value });
          if (!finished) scheduleCheckpoint();
        },
        renderQuality: initial.renderQuality,
        pixelAlignDrag: initial.pixelAlignDrag,
        rasterQuality: initial.rasterQuality,
        rasterTarget: initial.rasterTarget,
        rasterBudget: initial.rasterBudget,
        onRasterInfo: setRasterInfo,
        onPocketPitch: setSidePitch,
        onPocketSelectionLimit: (limit) =>
          warn(`Можно выбрать не больше ${limit} деталей.`),
        cameraView: session.cameraView,
        onCameraViewChange: (view) => {
          currentCameraView = view;
          scheduleCheckpoint();
        },
        pocketAnchor: session.pocketAnchor,
        onPocketAnchorChange: (anchor) => {
          if (
            !finished &&
            (latestParty?.pocketAnchor !== anchor ||
              latestParty?.pocketZoom !== currentPocketZoom ||
              !sameCameraView(latestParty?.cameraView, currentCameraView))
          )
            scheduleCheckpoint();
        },
        touchTolerance: initial.touchTolerance,
        mouseTolerance: initial.mouseTolerance,
        snapTolerance: initial.snapTolerance,
        angleTolerance: initial.angleTolerance,
        rotationGesture: initial.rotationGesture,
        overlapEffect: initial.overlapEffect,
      },
    );
    board.current = instance;
    const unbindSettings = bindGameSettings(store, instance, initial);
    syncVisibility();
    const interval = setInterval(checkpoint, 15000);
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", syncVisibility);
    return () => {
      unbindSettings();
      pause();
      clearInterval(interval);
      clearTimeout(completionTimer);
      clearTimeout(metadataSaveTimer);
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", syncVisibility);
      instance.destroy();
      board.current = null;
    };
  }, [session]);
  // One decoded image per active game, released on leaving it (not on restart).
  useEffect(() => {
    const image = session?.image;
    return () => {
      if (image instanceof ImageBitmap) image.close();
    };
  }, [session?.image]);

  return {
    board,
    base,
    top,
    pocket,
    pocketArea,
    dragLayer,
    sidePitch,
    pocketZoom,
    rasterInfo,
    result,
    setResult,
    pocketCount,
    freeCount,
    boxMode,
    progress,
    edgesOnly,
    frameComplete,
  };
}
