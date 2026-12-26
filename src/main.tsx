import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { game, type Group, type Picture } from "./game";
import "./style.css";
import { gridsFor, nearestGrid, type Grid } from "./grid";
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
  openImage,
  openParty,
  saveParty,
  deleteParty,
  deleteImage,
  newId,
  type Party,
  type GalleryImage,
} from "./library";

type Session = Party & {
  image: Picture;
  groups?: Group[];
  edgesOnly?: boolean;
};
type DeleteTarget =
  { type: "image"; item: GalleryImage } | { type: "party"; item: Party };
function Preview({ image, grid }: { image: Picture; grid?: Grid }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = grid?.cols,
    rows = grid?.rows;
  useEffect(() => {
    const c = ref.current!;
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(image, 0, 0, c.width, c.height);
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
  }, [image, cols, rows]);
  return (
    <canvas
      ref={ref}
      aria-label={
        grid
          ? `Предпросмотр сетки: ${grid.cols} × ${grid.rows}, ${grid.count} деталей`
          : "Образец изображения"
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
  unit,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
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
        min="0"
        max={max}
        step="1"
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
    [modal, setModal] = useState<"settings" | "restart" | "preview" | null>(
      null,
    ),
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
    board = useRef<ReturnType<typeof game> | null>(null),
    previewTrigger = useRef<HTMLButtonElement>(null),
    menuTrigger = useRef<HTMLButtonElement>(null),
    openingModal = useRef(false),
    lastSave = useRef<Promise<void>>(Promise.resolve());
  function openMenuModal(value: "settings" | "restart") {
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
  function changePocket(value: boolean) {
    setPocketEnabled(value);
    storeSetting("pocketEnabled", String(value));
    board.current?.setPocketEnabled(value);
  }
  const storageError = () => warn("Браузер не смог сохранить партию.");
  useEffect(() => {
    loadLibrary()
      .then(({ images, parties }) => {
        setImages(images);
        setParties(parties);
        if (parties.length) setTab("parties");
      })
      .catch(() => warn("Не удалось открыть сохранённую библиотеку."))
      .finally(() => wait(false));
  }, []);
  useEffect(() => {
    if (!session) return;
    const instance = game(
      base.current!,
      top.current!,
      session.image,
      session.cols,
      session.rows,
      session.seed,
      session.groups,
      (groups, complete, filtered, visiblePocketCount, workspaceMargins) => {
        setFrameComplete(complete);
        setEdgesOnly(filtered);
        const progress = Math.max(...groups.map((g) => g.ids.length));
        count(progress);
        setPocketCount(visiblePocketCount);
        setFreeCount(
          groups.filter((g) => !g.locked && !g.inPocket && g.ids.length === 1)
            .length,
        );
        const { id, imageId, cols, rows, seed, geometry } = session;
        const party: Party = {
          id,
          imageId,
          cols,
          rows,
          seed,
          geometry,
          workspaceMargins,
          progress,
          updatedAt: Date.now(),
        };
        setParties((items) => [
          party,
          ...items.filter((p) => p.id !== party.id),
        ]);
        lastSave.current = saveParty(party, {
          groups,
          edgesOnly: filtered,
        }).catch(storageError);
      },
      session.edgesOnly,
      background,
      session.geometry,
      {
        pocket: pocket.current!,
        pocketArea: pocketArea.current!,
        pocketEnabled,
        touchTolerance,
        mouseTolerance,
        snapTolerance,
        workspaceMargins: session.workspaceMargins,
      },
    );
    board.current = instance;
    return () => {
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
    warn("");
    closePicture();
    play(undefined);
    setTab(next);
  }
  function restartGame() {
    if (!session) return;
    setModal(null);
    warn("");
    play({
      ...session,
      groups: undefined,
      edgesOnly: false,
      progress: 0,
    });
  }
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    wait(true);
    warn("");
    let failed = 0;
    for (const file of files) {
      try {
        const image = await importImage(file);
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
      play({ ...party, image, ...state });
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
              {session && (
                <>
                  <Menu.Separator className="menu-divider" />
                  <Menu.Label className="menu-status">
                    {progress === total ? "Пазл собран!" : "Крупнейшая группа"}
                    <strong>
                      {progress} из {total} ·{" "}
                      {new Intl.NumberFormat("ru-RU", {
                        maximumFractionDigits: 1,
                      }).format((progress / total) * 100)}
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
              aria-label="Деталей в крупнейшей группе"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={total}
            >
              <span style={{ width: (progress / total) * 100 + "%" }} />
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
                title="Образец изображения"
                ref={previewTrigger}
                onClick={() => setModal("preview")}
              >
                <GameIcon name="preview" />
              </button>
            </div>
          </>
        )}
      </header>
      {session && (
        <main
          className={pocketEnabled ? "with-pocket" : ""}
          style={{ background: boardPalette(background).surface }}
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
            <div
              className="pocket-track"
              style={{ background: boardPalette(background).field }}
            >
              <canvas
                ref={pocket}
                tabIndex={pocketEnabled ? 0 : -1}
                aria-label={`Детали в кармане: ${pocketCount}. Прокрутка стрелками или колесом.`}
              />
            </div>
          </div>
        </main>
      )}
      {!session && !picture && (
        <LibraryScreen
          images={images}
          parties={parties}
          tab={tab}
          setTab={setTab}
          busy={busy}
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
              <Preview image={picture.image} grid={chosen} />
            </div>
            <div className="setup-info">
              <strong title={picture.item.name}>{picture.item.name}</strong>
              <small>
                {picture.image.width} × {picture.image.height}
              </small>
            </div>
            <div className="setup-controls">
              <label>
                Количество деталей
                <select
                  value={chosen?.value ?? ""}
                  onChange={(e) => select(e.target.value)}
                >
                  {grids.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.count} шт. · {g.cols} × {g.rows}
                    </option>
                  ))}
                </select>
              </label>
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
                    cols,
                    rows,
                    seed: Math.floor(Math.random() * 2 ** 32),
                    geometry: 4,
                    progress: 0,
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
      {session && (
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
              borderColor: boardPalette(background).border,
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
