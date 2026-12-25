import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { get, setMany } from "idb-keyval";
import { game, type Group, type Picture } from "./game";
import { landscape } from "./scene";
import "./style.css";
import { gridsFor, nearestGrid } from "./grid";
import { boardPalette, defaultBackground, validBackground } from "./colors";
import type { GeometryVersion } from "./cut";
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

type Config = {
  cols: number;
  rows: number;
  file?: File;
  seed?: number;
  geometry?: GeometryVersion;
};
type Session = Config & {
  image: Picture;
  groups?: Group[];
  edgesOnly?: boolean;
};
async function decode(file?: File) {
  if (!file) return landscape();
  const raw = await createImageBitmap(file);
  const factor = Math.min(
    1,
    6144 / Math.max(raw.width, raw.height),
    Math.sqrt(18000000 / (raw.width * raw.height)),
  );
  if (factor === 1) return raw;
  const result = await createImageBitmap(raw, {
    resizeWidth: Math.max(1, Math.round(raw.width * factor)),
    resizeHeight: Math.max(1, Math.round(raw.height * factor)),
  });
  raw.close();
  return result;
}
function Preview({ image }: { image: Picture }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
  }, [image]);
  return <canvas ref={ref} />;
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
    [setup, show] = useState(true),
    [picture, choose] = useState<{ image: Picture; file?: File }>(),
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
        return localStorage.getItem("pocketEnabled") === "true";
      } catch {
        return false;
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
    input = useRef<HTMLInputElement>(null),
    board = useRef<ReturnType<typeof game> | null>(null),
    previewTrigger = useRef<HTMLButtonElement>(null),
    menuTrigger = useRef<HTMLButtonElement>(null),
    openingModal = useRef(false);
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
    (async () => {
      try {
        const cfg = await get<Config>("config"),
          groups = await get<Group[]>("groups"),
          savedEdgesOnly = await get<boolean>("edgesOnly");
        if (cfg && groups) {
          const image = await decode(cfg.file);
          choose({ image, file: cfg.file });
          select(cfg.cols + "×" + cfg.rows);
          play({ ...cfg, image, groups, edgesOnly: savedEdgesOnly });
          show(false);
        } else choose({ image: landscape() });
      } catch {
        choose({ image: landscape() });
        warn("Не удалось восстановить партию.");
      } finally {
        wait(false);
      }
    })();
  }, []);
  useEffect(() => {
    if (!session) return;
    let first = true;
    const instance = game(
      base.current!,
      top.current!,
      session.image,
      session.cols,
      session.rows,
      session.seed ?? 17,
      session.groups,
      (groups, complete, filtered, visiblePocketCount) => {
        setFrameComplete(complete);
        setEdgesOnly(filtered);
        count(Math.max(...groups.map((g) => g.ids.length)));
        setPocketCount(visiblePocketCount);
        setFreeCount(
          groups.filter((g) => !g.locked && !g.inPocket && g.ids.length === 1)
            .length,
        );
        if (first && !session.groups) {
          const { file, cols, rows, seed, geometry } = session;
          setMany([
            ["config", { file, cols, rows, seed, geometry }],
            ["groups", groups],
            ["edgesOnly", filtered],
          ]).catch(storageError);
        } else
          setMany([
            ["groups", groups],
            ["edgesOnly", filtered],
          ]).catch(storageError);
        first = false;
      },
      session.edgesOnly,
      background,
      session.geometry ?? 1,
      {
        pocket: pocket.current!,
        pocketArea: pocketArea.current!,
        pocketEnabled,
        touchTolerance,
        mouseTolerance,
        snapTolerance,
      },
    );
    board.current = instance;
    return () => {
      instance.destroy();
      board.current = null;
    };
  }, [session]);
  function newGame() {
    warn("");
    show(true);
  }
  function restartGame() {
    if (!session) return;
    setModal(null);
    warn("");
    choose({ image: session.image, file: session.file });
    select(session.cols + "×" + session.rows);
    // Keep the exact original grid, profile version and seed. Only the
    // positions, attachments and saved progress are reset.
    play({
      image: session.image,
      file: session.file,
      cols: session.cols,
      rows: session.rows,
      seed: session.seed ?? 17,
      geometry: session.geometry ?? 1,
    });
    show(false);
  }
  async function upload(file?: File) {
    if (!file || busy) return;
    wait(true);
    warn("");
    try {
      const image = await decode(file);
      choose({ file, image });
    } catch {
      warn(
        "Не удалось открыть изображение. Выберите поддерживаемый браузером формат, например JPG, PNG или WebP.",
      );
    } finally {
      wait(false);
    }
  }
  const cols = chosen?.cols ?? 1,
    rows = chosen?.rows ?? 1;
  const total = session ? session.cols * session.rows : 0;
  return (
    <>
      <header className="game-header">
        <Menu.Root>
          <Menu.Trigger asChild>
            <button
              ref={menuTrigger}
              type="button"
              className="toolbar-button menu-trigger"
              aria-label="Меню игры"
              title="Меню игры"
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
              <Menu.Item disabled={setup} onSelect={newGame}>
                <GameIcon name="new" /> Новая игра
              </Menu.Item>
              {session && (
                <>
                  <Menu.Item
                    disabled={setup}
                    onSelect={() => openMenuModal("restart")}
                  >
                    <GameIcon name="restart" /> Начать заново
                  </Menu.Item>
                  <Menu.Item
                    disabled={setup}
                    onSelect={() => board.current?.fit()}
                  >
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
        {session && !setup && (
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
          style={{ background: boardPalette(background).outside }}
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
              {!pocketCount && (
                <span className="pocket-empty">
                  Перетащите сюда одиночные детали
                </span>
              )}
            </div>
          </div>
        </main>
      )}
      {setup && (
        <section
          aria-label="Новая игра"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files[0]);
          }}
        >
          <article>
            <div className="heading">
              <h1>Новая игра</h1>
              {session && (
                <button aria-label="Закрыть" onClick={() => show(false)}>
                  ×
                </button>
              )}
            </div>
            <div className="preview">
              {picture && <Preview image={picture.image} />}
            </div>
            <div className="line">
              <small>
                {picture?.file?.name ?? "Горное озеро"}
                <br />
                {picture && picture.image.width + " × " + picture.image.height}
              </small>
              <input
                hidden
                ref={input}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button disabled={busy} onClick={() => input.current?.click()}>
                Выбрать фото
              </button>
            </div>
            <label>
              Размер сетки
              <select
                value={chosen?.value ?? ""}
                onChange={(e) => select(e.target.value)}
              >
                {grids.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.cols} × {g.rows} · {g.count} шт.
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={busy || !picture}
              className="primary start"
              onClick={() => {
                if (picture) {
                  select(chosen!.value);
                  play({
                    ...picture,
                    cols,
                    rows,
                    seed: Math.floor(Math.random() * 2 ** 32),
                    geometry: 4,
                  });
                  show(false);
                }
              }}
            >
              {busy ? "Загрузка…" : "Начать игру"}
            </button>
            {session && progress !== total && (
              <footer>Новая игра заменит текущее сохранение</footer>
            )}
          </article>
        </section>
      )}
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
