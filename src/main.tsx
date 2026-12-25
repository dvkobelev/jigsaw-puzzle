import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { get, setMany } from "idb-keyval";
import { game, type Group, type Picture } from "./game";
import { landscape } from "./scene";
import "./style.css";
import { gridsFor, nearestGrid } from "./grid";
import { boardPalette, defaultBackground, validBackground } from "./colors";
import type { GeometryVersion } from "./cut";
import { defaultTouchTolerance, validTouchTolerance } from "./hit";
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
    [touchTolerance, setTouchTolerance] = useState(() => {
      try {
        const saved = localStorage.getItem("touchTolerance");
        return saved === null
          ? defaultTouchTolerance
          : validTouchTolerance(Number(saved));
      } catch {
        return defaultTouchTolerance;
      }
    }),
    [pocketEnabled, setPocketEnabled] = useState(() => {
      try {
        return localStorage.getItem("pocketEnabled") === "true";
      } catch {
        return false;
      }
    }),
    [menuOpen, setMenuOpen] = useState(false),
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
    preview = useRef<HTMLDialogElement>(null),
    settings = useRef<HTMLDialogElement>(null),
    restart = useRef<HTMLDialogElement>(null),
    menu = useRef<HTMLDivElement>(null),
    menuTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    function closeOutside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuTrigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);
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
      },
    );
    board.current = instance;
    return () => {
      instance.destroy();
      board.current = null;
    };
  }, [session]);
  function newGame() {
    setMenuOpen(false);
    warn("");
    show(true);
  }
  function restartGame() {
    if (!session) return;
    restart.current?.close();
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
        <div className="game-menu" ref={menu}>
          <button
            ref={menuTrigger}
            type="button"
            className="toolbar-button menu-trigger"
            aria-label="Меню игры"
            aria-expanded={menuOpen}
            aria-controls="game-menu-panel"
            onClick={() => setMenuOpen(!menuOpen)}
            title="Меню игры"
          >
            <GameIcon name="menu" />
          </button>
          {menuOpen && (
            <>
              <div
                className="menu-backdrop"
                aria-hidden="true"
                onClick={() => setMenuOpen(false)}
              />
              <div
                id="game-menu-panel"
                className="game-menu-panel"
                role="group"
                aria-label="Действия с игрой"
              >
                <div className="menu-app">
                  <img src="./icon.svg" width="28" alt="" />
                  <span>
                    Пазлы <small>v{version}</small>
                  </span>
                </div>
                <button type="button" disabled={setup} onClick={newGame}>
                  <GameIcon name="new" /> Новая игра
                </button>
                {session && (
                  <button
                    type="button"
                    disabled={setup}
                    onClick={() => {
                      setMenuOpen(false);
                      restart.current?.showModal();
                    }}
                  >
                    <GameIcon name="restart" /> Начать заново
                  </button>
                )}
                {session && (
                  <button
                    type="button"
                    disabled={setup}
                    onClick={() => {
                      setMenuOpen(false);
                      board.current?.fit();
                    }}
                  >
                    <GameIcon name="fit" /> Вместить поле
                  </button>
                )}
                <div className="menu-divider" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    settings.current?.showModal();
                  }}
                >
                  <GameIcon name="settings" /> Настройки
                </button>
              </div>
            </>
          )}
        </div>
        <div className="game-identity">
          <span className="brand-name">Пазлы</span>
          <small className="version">v{version}</small>
        </div>
        {session && !setup && (
          <>
            <div className="game-progress" title="Деталей в крупнейшей группе">
              <span className="progress">
                {progress === total ? "Готово!" : progress + " / " + total}
              </span>
              <span className="progress-track" aria-hidden="true">
                <span style={{ width: (progress / total) * 100 + "%" }} />
              </span>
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
                <span className="action-label">Края</span>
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
                  <span className="action-label">В карман</span>
                </button>
              )}
              <button
                type="button"
                className="toolbar-button"
                aria-label="Образец"
                title="Образец изображения"
                onClick={() => preview.current?.showModal()}
              >
                <GameIcon name="preview" />
                <span className="action-label">Образец</span>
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
          <dialog
            className="image-dialog"
            ref={preview}
            aria-label="Образец изображения"
            onClick={() => preview.current?.close()}
          >
            <button
              type="button"
              className="close-preview"
              aria-label="Закрыть образец"
            >
              ×
            </button>
            <Preview image={session.image} />
          </dialog>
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
      <dialog
        className="restart-dialog"
        ref={restart}
        aria-labelledby="restart-title"
        onClose={() => menuTrigger.current?.focus()}
      >
        <div className="heading">
          <h1 id="restart-title">Начать заново?</h1>
        </div>
        <p>
          Текущая сборка будет сброшена. Изображение и форма деталей останутся
          прежними.
        </p>
        <div className="dialog-actions">
          <button
            type="button"
            onClick={() => restart.current?.close()}
            autoFocus
          >
            Отмена
          </button>
          <button type="button" className="primary" onClick={restartGame}>
            Начать заново
          </button>
        </div>
      </dialog>
      <dialog
        className="settings-dialog"
        ref={settings}
        aria-labelledby="settings-title"
        onClose={() => menuTrigger.current?.focus()}
      >
        <div className="heading">
          <h1 id="settings-title">Настройки</h1>
          <button
            aria-label="Закрыть настройки"
            onClick={() => settings.current?.close()}
          >
            ×
          </button>
        </div>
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
        <div className="touch-setting">
          <label htmlFor="touch-tolerance">
            Допуск касания
            <output htmlFor="touch-tolerance">
              {touchTolerance ? touchTolerance + " px" : "Выкл."}
            </output>
          </label>
          <input
            id="touch-tolerance"
            type="range"
            min="0"
            max="24"
            step="1"
            value={touchTolerance}
            aria-valuetext={
              touchTolerance ? touchTolerance + " пикселей" : "Выключен"
            }
            onChange={(e) => changeTouchTolerance(Number(e.target.value))}
          />
          <small>Только для сенсорного управления</small>
        </div>
        <label className="pocket-setting">
          Карман для деталей
          <input
            type="checkbox"
            checked={pocketEnabled}
            onChange={(e) => changePocket(e.target.checked)}
          />
        </label>
      </dialog>
      {error && (
        <aside role="alert" onClick={() => warn("")}>
          {error}
        </aside>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
