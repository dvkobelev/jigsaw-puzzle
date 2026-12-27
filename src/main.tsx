import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createRoot } from "react-dom/client";
import { game, type Group, type Picture } from "./game";
import "./style.css";
import { gridsFor, nearestGrid, type Grid } from "./grid";
import { GridPicker } from "./grid-picker";
import {
  validPocketMode,
  validPocketWidth,
  validPocketSize,
  defaultPocketSize,
  resolvePocketPosition,
  maxPocketWidth,
  type PocketMode,
} from "./pocket";
import { boardPalette, defaultBackground, validBackground } from "./colors";
import {
  defaultTouchTolerance,
  validTouchTolerance,
  defaultMouseTolerance,
  validMouseTolerance,
} from "./hit";
import { defaultSnapTolerance, validSnapTolerance } from "./assembly";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Modal } from "./modal";
import { version } from "../package.json";
import { GameIcon } from "./icons";
import { LibraryScreen, type LibraryTab } from "./gallery";
import {
  builtins,
  loadLibrary,
  importImage,
  importSharedImages,
  openImage,
  openParty,
  saveParty,
  savePartyMetadata,
  deleteParty,
  deleteImage,
  newId,
  type Party,
  type GalleryImage,
} from "./library";
import {
  defaultRasterQuality,
  autoRasterBudget,
  budgetMiB,
  rasterBudgetOptions,
  validRasterBudget,
  rasterQualityOptions,
  validRasterQuality,
  type RasterInfo,
} from "./raster";
import { useAppUpdate } from "./update";
import { playClock, formatPlayTime } from "./play-time";
import {
  paintPreview,
  shuffled,
  validSurpriseMode,
  imageSurpriseMode,
  formatMegapixels,
  type SurpriseMode,
} from "./surprise";
import {
  assemblyProgress,
  progressTarget,
  progressPercent,
  progressVersion,
} from "./progress";

type Session = Party & {
  image: Picture;
  surprise?: boolean;
  groups?: Group[];
  edgesOnly?: boolean;
};
type DeleteTarget =
  { type: "image"; item: GalleryImage } | { type: "party"; item: Party };
function Preview({
  image,
  grid,
  surprise = "none",
  label = "Образец изображения",
}: {
  image: Picture;
  grid?: Grid;
  surprise?: SurpriseMode;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = grid?.cols,
    rows = grid?.rows;
  useEffect(() => {
    const c = ref.current!;
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    const ctx = c.getContext("2d")!;
    paintPreview(ctx, image, c.width, c.height, surprise);
    if (!cols || !rows) return;
    ctx.beginPath();
    for (let x = 1; x < cols; x++) {
      const px = (x * c.width) / cols;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, c.height);
    }
    for (let y = 1; y < rows; y++) {
      const py = (y * c.height) / rows;
      ctx.moveTo(0, py);
      ctx.lineTo(c.width, py);
    }
    // A dark edge and light centre stay legible over light and dark photos.
    // Fade the lines for exceptionally dense grids to avoid obscuring the photo.
    const spacing = Math.min(
      cols > 1 ? c.width / cols : Infinity,
      rows > 1 ? c.height / rows : Infinity,
    );
    ctx.globalAlpha = Math.min(1, spacing / 5);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(255,255,255,0.84)";
    ctx.stroke();
    ctx.globalAlpha = 1;
  }, [image, cols, rows, surprise]);
  return (
    <canvas
      ref={ref}
      aria-label={
        grid
          ? `Предпросмотр сетки: ${grid.cols} × ${grid.rows}, ${grid.count} деталей`
          : label
      }
    />
  );
}
function readNumberSetting(key: string, validate: (value: unknown) => number) {
  try {
    const saved = localStorage.getItem(key);
    return validate(saved === null ? undefined : Number(saved));
  } catch {
    return validate(undefined);
  }
}
function RangeSetting({
  id,
  label,
  value,
  max,
  min = 0,
  step = 1,
  unit,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  min?: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
  hint?: string;
}) {
  const display = value || unit === "%" ? value + unit : "Выкл.";
  return (
    <div className="touch-setting">
      <label htmlFor={id}>
        {label}
        <output htmlFor={id}>{display}</output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <small>{hint}</small>}
    </div>
  );
}
function App() {
  const [session, play] = useState<Session>(),
    [picture, choose] = useState<{ image: Picture; item: GalleryImage }>(),
    [images, setImages] = useState<GalleryImage[]>(builtins),
    [surpriseImport, setSurpriseImport] = useState<SurpriseMode>(() => {
      try {
        return validSurpriseMode(localStorage.getItem("surpriseImport"));
      } catch {
        return "none";
      }
    }),
    [parties, setParties] = useState<Party[]>([]),
    [tab, setTab] = useState<LibraryTab>("gallery"),
    [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null),
    [grid, select] = useState("6×4"),
    [background, setBackground] = useState(() => {
      try {
        const saved = localStorage.getItem("background");
        return validBackground(saved) ? saved : defaultBackground;
      } catch {
        return defaultBackground;
      }
    }),
    [touchTolerance, setTouchTolerance] = useState(() =>
      readNumberSetting("touchTolerance", validTouchTolerance),
    ),
    [mouseTolerance, setMouseTolerance] = useState(() =>
      readNumberSetting("mouseTolerance", validMouseTolerance),
    ),
    [snapTolerance, setSnapTolerance] = useState(() =>
      readNumberSetting("snapTolerance", validSnapTolerance),
    ),
    [pocketEnabled, setPocketEnabled] = useState(() => {
      try {
        return localStorage.getItem("pocketEnabled") !== "false";
      } catch {
        return true;
      }
    }),
    [pocketMode, setPocketMode] = useState<PocketMode>(() => {
      try {
        return validPocketMode(localStorage.getItem("pocketMode"));
      } catch {
        return "auto";
      }
    }),
    [legacyPocketWidth] = useState(() =>
      readNumberSetting("pocketWidth", validPocketWidth),
    ),
    [pocketColumns, setPocketColumns] = useState(() =>
      readNumberSetting("pocketColumns", (v) =>
        typeof v === "number" && Number.isFinite(v)
          ? Math.max(1, Math.min(20, Math.round(v)))
          : 0,
      ),
    ),
    [pocketSize, setPocketSize] = useState(() =>
      readNumberSetting("pocketSize", validPocketSize),
    ),
    [sidePitch, setSidePitch] = useState(76),
    [rasterQuality, setRasterQuality] = useState(() =>
      readNumberSetting("rasterQuality", validRasterQuality),
    ),
    [rasterBudget, setRasterBudget] = useState(() =>
      readNumberSetting("rasterBudget", validRasterBudget),
    ),
    [rasterInfo, setRasterInfo] = useState<RasterInfo>(),
    [windowSize, setWindowSize] = useState(() => ({
      width: innerWidth,
      height: innerHeight,
    })),
    [modal, setModal] = useState<
      "settings" | "restart" | "preview" | "complete" | "update" | null
    >(null),
    [result, setResult] = useState<Party>(),
    [pocketCount, setPocketCount] = useState(0),
    [freeCount, setFreeCount] = useState(0),
    [error, warn] = useState(""),
    [progress, count] = useState(0),
    [edgesOnly, setEdgesOnly] = useState(false),
    [frameComplete, setFrameComplete] = useState(false),
    [busy, wait] = useState(true);
  const base = useRef<HTMLCanvasElement>(null),
    top = useRef<HTMLCanvasElement>(null),
    pocket = useRef<HTMLCanvasElement>(null),
    pocketArea = useRef<HTMLDivElement>(null),
    dragLayer = useRef<HTMLCanvasElement>(null),
    board = useRef<ReturnType<typeof game> | null>(null),
    previewTrigger = useRef<HTMLButtonElement>(null),
    menuTrigger = useRef<HTMLButtonElement>(null),
    openingModal = useRef(false),
    lastSave = useRef<Promise<boolean>>(Promise.resolve(true)),
    pocketResize = useRef<{
      id: number;
      x: number;
      start: number;
      current: number;
    } | null>(null);
  const pocketPosition = resolvePocketPosition(
    pocketMode,
    windowSize.width,
    windowSize.height,
  );
  const updater = useAppUpdate();
  const [hideUpdateNotice, setHideUpdateNotice] = useState(false);
  const maxColumns = Math.max(
    1,
    Math.floor(maxPocketWidth(windowSize.width) / sidePitch),
  );
  const effectiveColumns = Math.min(
    maxColumns,
    pocketColumns || Math.max(1, Math.floor(legacyPocketWidth / sidePitch)),
  );
  const effectivePocketWidth = effectiveColumns * sidePitch;
  useEffect(() => {
    if (!updater.available) setHideUpdateNotice(false);
  }, [updater.available]);
  useEffect(() => {
    const resize = () =>
      setWindowSize({ width: innerWidth, height: innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function persistPocketResize() {
    if (!pocketResize.current) return;
    storeSetting("pocketColumns", String(pocketResize.current.current));
    pocketResize.current = null;
  }
  function openMenuModal(value: "settings" | "restart" | "update") {
    openingModal.current = true;
    setModal(value);
  }
  const grids = useMemo(
    () => (picture ? gridsFor(picture.image.width, picture.image.height) : []),
    [picture],
  );
  const chosen =
    grids.find((g) => g.value === grid) ??
    (grids.length
      ? nearestGrid(
          grids,
          grid
            .split("×")
            .map(Number)
            .reduce((a, b) => a * b),
        )
      : undefined);
  function changeBackground(color: string) {
    if (!validBackground(color)) return;
    setBackground(color);
    try {
      localStorage.setItem("background", color);
    } catch {
      warn("Не удалось сохранить настройки.");
    }
    board.current?.setBackground(color);
  }
  function storeSetting(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      warn("Не удалось сохранить настройки.");
    }
  }
  function changeTouchTolerance(value: number) {
    setTouchTolerance(value);
    storeSetting("touchTolerance", String(value));
    board.current?.setTouchTolerance(value);
  }
  function changeMouseTolerance(value: number) {
    setMouseTolerance(value);
    storeSetting("mouseTolerance", String(value));
    board.current?.setMouseTolerance(value);
  }
  function changeSnapTolerance(value: number) {
    setSnapTolerance(value);
    storeSetting("snapTolerance", String(value));
    board.current?.setSnapTolerance(value);
  }
  function changeRasterQuality(value: number) {
    value = validRasterQuality(value);
    setRasterQuality(value);
    storeSetting("rasterQuality", String(value));
    board.current?.setRasterQuality(value);
  }
  function changeRasterBudget(value: number) {
    value = validRasterBudget(value);
    setRasterBudget(value);
    storeSetting("rasterBudget", String(value));
    board.current?.setRasterBudget(value);
  }
  function changePocketSize(value: number) {
    value = validPocketSize(value);
    // Keep the number of columns stable while changing their size.
    if (!pocketColumns) {
      const columns = Math.max(1, Math.floor(legacyPocketWidth / sidePitch));
      setPocketColumns(columns);
      storeSetting("pocketColumns", String(columns));
    }
    setPocketSize(value);
    storeSetting("pocketSize", String(value));
    board.current?.setPocketSize(value);
  }
  function changePocket(value: boolean) {
    setPocketEnabled(value);
    storeSetting("pocketEnabled", String(value));
    board.current?.setPocketEnabled(value);
  }
  const storageError = () => warn("Браузер не смог сохранить партию.");
  useEffect(() => {
    loadLibrary()
      .then(async ({ images, parties }) => {
        setImages(images);
        setParties(parties);
        const url = new URL(location.href);
        const shared = url.searchParams.get("shared");
        if (shared || url.searchParams.has("share-error")) {
          setTab("gallery");
          try {
            if (!shared) throw new Error("Share failed");
            const imported = await importSharedImages(shared, surpriseImport);
            setImages((items) => [
              ...items.filter(
                (item) =>
                  !imported.images.some((image) => image.id === item.id),
              ),
              ...imported.images,
            ]);
            if (imported.failed)
              warn(`Не удалось добавить изображений: ${imported.failed}.`);
          } catch {
            warn("Не удалось получить изображения из меню «Поделиться».");
          }
          url.searchParams.delete("shared");
          url.searchParams.delete("share-error");
          history.replaceState(null, "", url);
        } else if (parties.length) setTab("parties");
      })
      .catch(() => warn("Не удалось открыть сохранённую библиотеку."))
      .finally(() => wait(false));
  }, []);
  useEffect(() => {
    if (!session) return;
    const clock = playClock(session.elapsedMs);
    let latestParty: Party | undefined;
    let finished = false;
    let completionTimer: ReturnType<typeof setTimeout> | undefined;
    let pocketSaveTimer: ReturnType<typeof setTimeout> | undefined;
    const total = session.cols * session.rows;
    const previouslyFinished =
      session.groups?.some((group) => group.ids.length === total) ?? false;
    // A legacy complete game has no timing data. For an unfinished one,
    // start measuring now and label the result as partial.
    const timePartial = session.timePartial ?? session.elapsedMs === undefined;
    function checkpoint() {
      clearTimeout(pocketSaveTimer);
      pocketSaveTimer = undefined;
      if (!latestParty || finished) return;
      const elapsedMs = clock.read();
      const pocketAnchor = instance.getPocketAnchor();
      if (
        latestParty.elapsedMs === elapsedMs &&
        latestParty.pocketAnchor === pocketAnchor
      )
        return;
      const party = { ...latestParty, elapsedMs, pocketAnchor };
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
      ) => {
        clearTimeout(pocketSaveTimer);
        pocketSaveTimer = undefined;
        setFrameComplete(complete);
        setEdgesOnly(filtered);
        const progress = assemblyProgress(groups, total);
        count(progress);
        setPocketCount(visiblePocketCount);
        setFreeCount(
          groups.filter((g) => !g.locked && !g.inPocket && g.ids.length === 1)
            .length,
        );
        const completedNow =
          groups.some((g) => g.ids.length === total) && !finished;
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
          progress,
          progressVersion,
          elapsedMs,
          pocketAnchor,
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
            () => setModal("complete"),
            previouslyFinished ? 0 : 600,
          );
        }
      },
      session.edgesOnly,
      background,
      session.geometry,
      {
        pocket: pocket.current!,
        dragLayer: dragLayer.current!,
        pocketArea: pocketArea.current!,
        pocketEnabled,
        pocketSize,
        rasterQuality,
        rasterBudget,
        onRasterInfo: setRasterInfo,
        onPocketPitch: setSidePitch,
        pocketAnchor: session.pocketAnchor,
        onPocketAnchorChange: (anchor) => {
          clearTimeout(pocketSaveTimer);
          pocketSaveTimer = undefined;
          if (!finished && latestParty?.pocketAnchor !== anchor)
            pocketSaveTimer = setTimeout(checkpoint, 350);
        },
        touchTolerance,
        mouseTolerance,
        snapTolerance,
      },
    );
    board.current = instance;
    syncVisibility();
    const interval = setInterval(checkpoint, 15000);
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", syncVisibility);
    return () => {
      pause();
      clearInterval(interval);
      clearTimeout(completionTimer);
      clearTimeout(pocketSaveTimer);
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
  function closePicture() {
    if (picture?.image instanceof ImageBitmap) picture.image.close();
    choose(undefined);
  }
  function home(next: LibraryTab) {
    setModal(null);
    setResult(undefined);
    warn("");
    closePicture();
    play(undefined);
    setTab(next);
  }
  function restartGame() {
    if (!session) return;
    setModal(null);
    setResult(undefined);
    warn("");
    play({
      ...session,
      groups: undefined,
      edgesOnly: false,
      pocketAnchor: undefined,
      progress: 0,
      elapsedMs: 0,
      timePartial: false,
    });
  }
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    wait(true);
    warn("");
    let failed = 0;
    for (const file of surpriseImport !== "none" ? shuffled(files) : files) {
      try {
        const image = await importImage(file, undefined, surpriseImport);
        setImages((items) => [...items, image]);
      } catch {
        failed++;
      }
    }
    if (failed)
      warn(
        `Не удалось добавить изображений: ${failed}. Проверьте формат и свободное место в браузере.`,
      );
    wait(false);
  }
  async function selectImage(item: GalleryImage) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const image = await openImage(item);
      choose({ item, image });
    } catch {
      warn("Не удалось открыть изображение.");
    } finally {
      wait(false);
    }
  }
  async function resume(party: Party) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      await lastSave.current;
      const item = images.find((i) => i.id === party.imageId);
      const state = await openParty(party.id);
      if (!item || !state) throw new Error("Missing party or image");
      const image = await openImage(item);
      play({
        ...party,
        image,
        ...state,
        surprise: item.surpriseNumber !== undefined,
      });
    } catch {
      warn("Не удалось восстановить партию.");
    } finally {
      wait(false);
    }
  }
  function askDeleteImage(image: GalleryImage) {
    if (image.builtin) return;
    if (parties.some((p) => p.imageId === image.id)) {
      warn("Сначала удалите партии, использующие это изображение.");
      return;
    }
    setDeleteTarget({ type: "image", item: image });
  }
  async function confirmDelete() {
    if (!deleteTarget || busy) return;
    wait(true);
    try {
      await lastSave.current;
      if (deleteTarget.type === "image") {
        await deleteImage(deleteTarget.item.id);
        setImages((items) =>
          items.filter((i) => i.id !== deleteTarget.item.id),
        );
      } else {
        await deleteParty(deleteTarget.item.id);
        setParties((items) =>
          items.filter((p) => p.id !== deleteTarget.item.id),
        );
      }
      setDeleteTarget(null);
    } catch {
      warn("Не удалось удалить. Возможно, изображение используется в партии.");
    } finally {
      wait(false);
    }
  }
  const cols = chosen?.cols ?? 1,
    rows = chosen?.rows ?? 1;
  const total = session ? session.cols * session.rows : 0;
  const target = progressTarget(total);
  const percentage = progressPercent(progress, total);
  return (
    <>
      <header className={"game-header" + (!session ? " home-header" : "")}>
        <Menu.Root>
          <Menu.Trigger asChild>
            <button
              ref={menuTrigger}
              type="button"
              className="toolbar-button menu-trigger"
              aria-label="Меню игры"
              title="Меню игры"
              disabled={busy}
            >
              <GameIcon name="menu" />
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              className="game-menu-panel"
              align="start"
              sideOffset={10}
              collisionPadding={8}
              onCloseAutoFocus={(event) => {
                if (openingModal.current) {
                  event.preventDefault();
                  openingModal.current = false;
                }
              }}
            >
              <Menu.Label className="menu-app">
                <img src="./icon.svg" width="28" alt="" />
                <span>
                  Пазлы <small>v{version}</small>
                </span>
              </Menu.Label>
              <Menu.Item
                disabled={!session && !picture && tab === "gallery"}
                onSelect={() => home("gallery")}
              >
                <GameIcon name="new" /> Галерея
              </Menu.Item>
              <Menu.Item
                disabled={!session && !picture && tab === "parties"}
                onSelect={() => home("parties")}
              >
                <GameIcon name="edges" /> Мои партии
              </Menu.Item>
              {session && (
                <>
                  <Menu.Item onSelect={() => openMenuModal("restart")}>
                    <GameIcon name="restart" /> Начать заново
                  </Menu.Item>
                  <Menu.Item onSelect={() => board.current?.fit()}>
                    <GameIcon name="fit" /> Вместить поле
                  </Menu.Item>
                </>
              )}
              <Menu.Separator className="menu-divider" />
              <Menu.Item onSelect={() => openMenuModal("settings")}>
                <GameIcon name="settings" /> Настройки
              </Menu.Item>
              <Menu.Item
                onSelect={() => {
                  openMenuModal("update");
                  void updater.check();
                }}
              >
                <GameIcon name="restart" />{" "}
                {updater.available ? "Обновить игру" : "Проверить обновления"}
              </Menu.Item>
              {session && (
                <>
                  <Menu.Separator className="menu-divider" />
                  <Menu.Label className="menu-status">
                    {progress >= target ? "Пазл собран!" : "Прогресс сборки"}
                    <strong>
                      {progress} из {target} соединений ·{" "}
                      {new Intl.NumberFormat("ru-RU", {
                        maximumFractionDigits: 1,
                      }).format(percentage)}
                      %
                    </strong>
                  </Menu.Label>
                </>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        <div className="game-identity">
          <span className="brand-name">Пазлы</span>
          <small className="version">v{version}</small>
        </div>
        {session && (
          <>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Прогресс сборки"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={target}
            >
              <span style={{ width: percentage + "%" }} />
            </div>
            <div
              className="game-actions"
              role="group"
              aria-label="Игровые действия"
            >
              <button
                type="button"
                className="toolbar-button edge-filter"
                aria-pressed={edgesOnly}
                disabled={frameComplete}
                aria-label="Края"
                title={
                  frameComplete
                    ? "Рамка собрана"
                    : pocketEnabled
                      ? "Показать только крайние детали в кармане"
                      : "Показать только крайние детали"
                }
                onClick={() => board.current?.setEdgesOnly(!edgesOnly)}
              >
                <GameIcon name="edges" />
              </button>
              {pocketEnabled && (
                <button
                  type="button"
                  className="toolbar-button"
                  aria-label="Убрать одиночные детали в карман"
                  title={`Убрать одиночные детали в карман (в кармане: ${pocketCount})`}
                  disabled={!freeCount}
                  onClick={() => board.current?.collectPocket()}
                >
                  <GameIcon name="pocket" />
                </button>
              )}
              <button
                type="button"
                className="toolbar-button"
                aria-label="Образец"
                title={
                  session.surprise
                    ? "Изображение скрыто до сборки"
                    : "Образец изображения"
                }
                disabled={session.surprise}
                ref={previewTrigger}
                onClick={() => setModal("preview")}
              >
                <GameIcon
                  name={session.surprise ? "previewHidden" : "preview"}
                />
              </button>
            </div>
          </>
        )}
      </header>
      {updater.available && !hideUpdateNotice && !modal && !busy && (
        <div className="update-notice" role="status">
          Доступно обновление
          <button type="button" onClick={() => setModal("update")}>
            Обновить
          </button>
          <button
            type="button"
            aria-label="Отложить обновление"
            onClick={() => setHideUpdateNotice(true)}
          >
            ×
          </button>
        </div>
      )}
      {session && (
        <main
          className={
            pocketEnabled
              ? "with-pocket" +
                (pocketPosition === "right" ? " pocket-right" : "")
              : ""
          }
          style={
            {
              background: boardPalette(background).surface,
              "--pocket-width": effectivePocketWidth + "px",
              "--pocket-scale": pocketSize / 100,
            } as CSSProperties
          }
        >
          <canvas ref={base} aria-hidden="true" />
          <canvas ref={top} aria-label="Игровое поле" />
          <div
            ref={pocketArea}
            className="piece-pocket"
            hidden={!pocketEnabled}
            role="region"
            aria-label="Карман деталей"
          >
            {pocketEnabled && pocketPosition === "right" && (
              <div
                className="pocket-resizer"
                role="separator"
                aria-label="Ширина кармана"
                aria-orientation="vertical"
                aria-valuemin={sidePitch}
                aria-valuemax={maxColumns * sidePitch}
                aria-valuenow={effectivePocketWidth}
                aria-valuetext={`${effectiveColumns} ст.`}
                tabIndex={0}
                onPointerDown={(e) => {
                  if (e.button !== 0 || pocketResize.current) return;
                  e.preventDefault();
                  pocketResize.current = {
                    id: e.pointerId,
                    x: e.clientX,
                    start: effectivePocketWidth,
                    current: effectiveColumns,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const drag = pocketResize.current;
                  if (!drag || drag.id !== e.pointerId) return;
                  drag.current = Math.max(
                    1,
                    Math.min(
                      maxColumns,
                      Math.round((drag.start + drag.x - e.clientX) / sidePitch),
                    ),
                  );
                  setPocketColumns(drag.current);
                }}
                onPointerUp={persistPocketResize}
                onPointerCancel={persistPocketResize}
                onLostPointerCapture={persistPocketResize}
                onKeyDown={(e) => {
                  const value =
                    e.key === "ArrowLeft"
                      ? effectiveColumns + 1
                      : e.key === "ArrowRight"
                        ? effectiveColumns - 1
                        : e.key === "Home"
                          ? 1
                          : e.key === "End"
                            ? maxColumns
                            : undefined;
                  if (value === undefined) return;
                  e.preventDefault();
                  const columns = Math.max(1, Math.min(maxColumns, value));
                  setPocketColumns(columns);
                  storeSetting("pocketColumns", String(columns));
                }}
              />
            )}
            <div
              className="pocket-track"
              style={{ background: boardPalette(background).pocket }}
            >
              <canvas
                ref={pocket}
                data-position={pocketPosition}
                tabIndex={pocketEnabled ? 0 : -1}
                aria-label={`Детали в кармане: ${pocketCount}. Прокрутка стрелками или колесом.`}
              />
            </div>
          </div>
          <canvas ref={dragLayer} className="drag-layer" aria-hidden="true" />
        </main>
      )}
      {!session && !picture && (
        <LibraryScreen
          images={images}
          parties={parties}
          tab={tab}
          setTab={setTab}
          busy={busy}
          surprise={surpriseImport}
          onSurpriseChange={(value) => {
            setSurpriseImport(value);
            storeSetting("surpriseImport", String(value));
          }}
          onImport={upload}
          onImage={selectImage}
          onParty={resume}
          onDeleteImage={askDeleteImage}
          onDeleteParty={(item) => setDeleteTarget({ type: "party", item })}
        />
      )}
      {!session && picture && (
        <section className="setup-screen" aria-label="Новая партия">
          <article className="setup-card">
            <div className="setup-heading">
              <button
                type="button"
                className="setup-back"
                aria-label="Вернуться в галерею"
                onClick={closePicture}
              >
                <GameIcon name="back" /> Галерея
              </button>
              <h1>Новая партия</h1>
            </div>
            <div className="preview setup-preview">
              <Preview
                image={picture.image}
                grid={chosen}
                surprise={imageSurpriseMode(picture.item)}
              />
            </div>
            <div className="setup-info">
              <strong title={picture.item.name}>{picture.item.name}</strong>
              <small>
                {imageSurpriseMode(picture.item) === "hidden"
                  ? formatMegapixels(picture.item.width, picture.item.height)
                  : `${picture.image.width} × ${picture.image.height}`}
              </small>
            </div>
            <div className="setup-controls">
              <div className="grid-picker-label">Количество деталей</div>
              <GridPicker
                grids={grids}
                value={chosen?.value ?? ""}
                onChange={select}
              />
              <button
                disabled={busy || !chosen}
                className="primary start"
                onClick={() => {
                  if (!chosen) return;
                  select(chosen.value);
                  play({
                    id: newId(),
                    imageId: picture.item.id,
                    image: picture.image,
                    surprise: picture.item.surpriseNumber !== undefined,
                    cols,
                    rows,
                    seed: Math.floor(Math.random() * 2 ** 32),
                    geometry: 4,
                    progress: 0,
                    progressVersion,
                    elapsedMs: 0,
                    updatedAt: Date.now(),
                  });
                  choose(undefined);
                }}
              >
                Начать игру
              </button>
            </div>
          </article>
        </section>
      )}
      <Modal
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.type === "image"
            ? "Удалить изображение?"
            : "Удалить партию?"
        }
        className="restart-dialog"
        returnFocus={menuTrigger}
        description={
          deleteTarget?.type === "image"
            ? "Изображение будет удалено из локальной галереи."
            : "Прогресс этой партии будет удалён. Изображение останется в галерее."
        }
      >
        <div className="dialog-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => setDeleteTarget(null)}
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={busy}
            className="primary"
            onClick={confirmDelete}
          >
            Удалить
          </button>
        </div>
      </Modal>
      {session && !session.surprise && (
        <Modal
          open={modal === "preview"}
          onOpenChange={(open) => !open && setModal(null)}
          title="Образец"
          className="image-dialog"
          returnFocus={previewTrigger}
        >
          <Preview image={session.image} />
        </Modal>
      )}
      {session && result && (
        <Modal
          open={modal === "complete"}
          onOpenChange={(open) => !open && setModal(null)}
          title="Пазл собран!"
          className="completion-dialog"
          returnFocus={menuTrigger}
        >
          <div className="completion-picture">
            <Preview image={session.image} label="Собранное изображение" />
          </div>
          <div className="completion-stats">
            <div>
              <small>Деталей</small>
              <strong>{result.cols * result.rows}</strong>
            </div>
            <div>
              <small>
                {result.timePartial && result.elapsedMs !== undefined
                  ? "Время с обновления"
                  : "Время игры"}
              </small>
              <strong>
                {result.elapsedMs === undefined
                  ? "Нет данных"
                  : formatPlayTime(result.elapsedMs)}
              </strong>
            </div>
          </div>
          <button
            type="button"
            className="primary start"
            onClick={() => home("gallery")}
          >
            Выбрать другое изображение
          </button>
        </Modal>
      )}
      <Modal
        open={modal === "restart"}
        onOpenChange={(open) => !open && setModal(null)}
        title="Начать заново?"
        className="restart-dialog"
        returnFocus={menuTrigger}
        description="Текущая сборка будет сброшена. Изображение и форма деталей останутся прежними."
      >
        <div className="dialog-actions">
          <button type="button" onClick={() => setModal(null)}>
            Отмена
          </button>
          <button type="button" className="primary" onClick={restartGame}>
            Начать заново
          </button>
        </div>
      </Modal>
      <Modal
        open={modal === "update"}
        onOpenChange={(open) => !open && !updater.applying && setModal(null)}
        title="Обновление игры"
        className="update-dialog"
        returnFocus={menuTrigger}
      >
        <p role="status">
          {updater.applying
            ? "Установка обновления…"
            : updater.available
              ? "Доступна новая версия. Текущая партия и изображения сохранятся."
              : updater.checking
                ? "Проверка обновлений…"
                : updater.message}
        </p>
        <div className="dialog-actions">
          <button
            type="button"
            disabled={updater.applying}
            onClick={() => setModal(null)}
          >
            Закрыть
          </button>
          {updater.available ? (
            <button
              type="button"
              className="primary"
              disabled={updater.applying || busy}
              onClick={async () => {
                board.current?.prepareForUpdate();
                if (!(await lastSave.current)) {
                  warn("Не удалось сохранить партию. Обновление отложено.");
                  return;
                }
                await updater.apply();
              }}
            >
              Обновить
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={updater.checking}
              onClick={() => void updater.check()}
            >
              Проверить
            </button>
          )}
        </div>
        {updater.available && updater.message && (
          <small>{updater.message}</small>
        )}
      </Modal>
      <Modal
        open={modal === "settings"}
        onOpenChange={(open) => !open && setModal(null)}
        title="Настройки"
        className="settings-dialog"
        returnFocus={menuTrigger}
      >
        <label className="background-setting">
          Цвет фона
          <span className="color-control">
            <span>{background.toUpperCase()}</span>
            <input
              aria-label="Цвет фона"
              type="color"
              value={background}
              onChange={(e) => changeBackground(e.target.value)}
            />
          </span>
        </label>
        <div className="swatches" aria-label="Готовые цвета">
          {[
            "#eceeeb",
            "#d4d7da",
            "#8b959f",
            "#3c444b",
            "#273b35",
            "#baa98d",
          ].map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={background === color}
              style={{ background: color }}
              onClick={() => changeBackground(color)}
            />
          ))}
        </div>
        <div className="color-preview" style={{ background }}>
          <div
            style={{
              background: boardPalette(background).field,
            }}
          />
        </div>
        <button
          className="start"
          onClick={() => changeBackground(defaultBackground)}
        >
          Сбросить цвет
        </button>
        <RangeSetting
          id="touch-tolerance"
          label="Допуск касания"
          value={touchTolerance}
          max={24}
          unit=" px"
          onChange={changeTouchTolerance}
          hint={`По умолчанию: ${defaultTouchTolerance} px`}
        />
        <RangeSetting
          id="mouse-tolerance"
          label="Допуск мыши"
          value={mouseTolerance}
          max={24}
          unit=" px"
          onChange={changeMouseTolerance}
          hint={`По умолчанию: ${defaultMouseTolerance} px`}
        />
        <RangeSetting
          id="snap-tolerance"
          label="Дальность сцепления"
          value={snapTolerance}
          max={50}
          unit="%"
          onChange={changeSnapTolerance}
          hint={`От меньшей стороны детали. По умолчанию: ${defaultSnapTolerance}% (ранее 24%).`}
        />
        <label className="pocket-setting">
          Карман для деталей
          <input
            type="checkbox"
            checked={pocketEnabled}
            onChange={(e) => changePocket(e.target.checked)}
          />
        </label>
        <label className="pocket-position-setting">
          Расположение кармана
          <select
            value={pocketMode}
            disabled={!pocketEnabled}
            onChange={(e) => {
              const mode = validPocketMode(e.target.value);
              setPocketMode(mode);
              storeSetting("pocketMode", mode);
            }}
          >
            <option value="auto">Авто</option>
            <option value="bottom">Снизу</option>
            <option value="right">Справа</option>
          </select>
        </label>
        <div className="touch-setting">
          <label htmlFor="raster-quality">Разрешение мелких деталей</label>
          <select
            id="raster-quality"
            value={rasterQuality}
            onChange={(e) => changeRasterQuality(Number(e.target.value))}
          >
            {rasterQualityOptions.map((value) => (
              <option key={value} value={value}>
                {value === 100
                  ? "До 100% (без увеличения)"
                  : `До ${value}%${value === defaultRasterQuality ? " (по умолчанию)" : ""}`}
              </option>
            ))}
          </select>
          <small>
            Повышает чёткость контура и рельефа в пределах лимита кэша.
          </small>
        </div>
        <div className="touch-setting">
          <label htmlFor="raster-budget">Лимит кэша деталей</label>
          <select
            id="raster-budget"
            value={rasterBudget}
            onChange={(e) => changeRasterBudget(Number(e.target.value))}
          >
            {rasterBudgetOptions.map((value) => (
              <option key={value} value={value}>
                {value === 0
                  ? `Авто (≈ ${budgetMiB(autoRasterBudget(matchMedia("(pointer: coarse)").matches))} МиБ)`
                  : `${value} Мп (≈ ${budgetMiB(value)} МиБ)`}
              </option>
            ))}
          </select>
          <small>
            Высокий лимит может замедлить создание деталей и вызвать
            перезагрузку вкладки из-за нехватки памяти.
          </small>
          {session && rasterInfo && (
            <small role="status">
              Фактически: {Math.round(rasterInfo.scale * 100)}% ·{" "}
              {rasterInfo.width} × {rasterInfo.height} px · кэш ≈{" "}
              {Math.round((rasterInfo.pixels * 4) / 1048576)} МиБ
            </small>
          )}
        </div>
        <RangeSetting
          id="pocket-size"
          label="Размер деталей в кармане"
          value={pocketSize}
          min={60}
          max={150}
          step={5}
          unit="%"
          onChange={changePocketSize}
          hint={`По умолчанию: ${defaultPocketSize}%`}
        />
      </Modal>
      {error && (
        <aside role="alert" onClick={() => warn("")}>
          {error}
        </aside>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
