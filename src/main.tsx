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
    settings = useRef<HTMLDialogElement>(null);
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
      <header>
        <strong>
          <img src="./icon.svg" width="32" alt="" />
          <span className="brand-name">Пазлы</span>
          <small className="version">v{version}</small>
        </strong>
        <button
          className="settings-button"
          aria-label="Настройки"
          title="Настройки"
          onClick={() => settings.current?.showModal()}
        >
          ⚙
        </button>
        {session && !setup && (
          <>
            <span className="progress" title="Деталей в крупнейшей группе">
              {progress === total ? (
                <>
                  <span className="desktop-label">Пазл собран!</span>
                  <span className="mobile-label">Готово!</span>
                </>
              ) : (
                progress + " / " + total
              )}
            </span>
            <button
              className="sample-button"
              aria-label="Образец"
              onClick={() => preview.current?.showModal()}
            >
              Образец
            </button>
            <button
              className="primary new-game-button"
              aria-label="Новая игра"
              onClick={() => {
                warn("");
                show(true);
              }}
            >
              <span className="desktop-label">Новая игра</span>
              <span className="mobile-label">Новая</span>
            </button>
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
            <div className="pocket-header">
              <span className="pocket-title">
                Карман <small>{pocketCount}</small>
              </span>
              <button
                type="button"
                className="pocket-page"
                aria-label="Предыдущие детали"
                disabled={!pocketCount}
                onClick={() => board.current?.pagePocket(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                className="pocket-page"
                aria-label="Следующие детали"
                disabled={!pocketCount}
                onClick={() => board.current?.pagePocket(1)}
              >
                ›
              </button>
              <button
                type="button"
                className="pocket-collect"
                title="Переместить все одиночные незакреплённые детали в карман"
                aria-label="Убрать одиночные детали в карман"
                disabled={!freeCount}
                onClick={() => board.current?.collectPocket()}
              >
                Убрать
              </button>
            </div>
            <div
              className="pocket-track"
              style={{ background: boardPalette(background).field }}
            >
              <canvas ref={pocket} aria-label="Детали в кармане" />
              {!pocketCount && (
                <span className="pocket-empty">
                  Перетащите сюда одиночные детали
                </span>
              )}
            </div>
          </div>
          <nav aria-label="Действия и масштаб">
            <button
              type="button"
              className="edge-filter"
              aria-pressed={edgesOnly}
              disabled={frameComplete}
              title={
                frameComplete
                  ? "Рамка собрана"
                  : "Показать только крайние детали"
              }
              onClick={() => board.current?.setEdgesOnly(!edgesOnly)}
            >
              <span className="frame-icon" aria-hidden="true" />
              <span>Края</span>
            </button>
            <span className="nav-divider" aria-hidden="true" />
            <button
              className="zoom-step"
              aria-label="Уменьшить"
              title="Уменьшить"
              onClick={() => board.current?.zoom(0.8)}
            >
              −
            </button>
            <button onClick={() => board.current?.fit()}>Вместить</button>
            <button
              className="zoom-step"
              aria-label="Увеличить"
              title="Увеличить"
              onClick={() => board.current?.zoom(1.25)}
            >
              +
            </button>
          </nav>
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
        className="settings-dialog"
        ref={settings}
        aria-labelledby="settings-title"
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
