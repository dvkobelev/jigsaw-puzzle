import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { get, setMany } from "idb-keyval";
import { game, type Group, type Picture } from "./game";
import { landscape } from "./scene";
import "./style.css";
import { version } from "../package.json";

type Config = { cols: number; rows: number; file?: File; seed?: number };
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
    c.width = 960;
    c.height = Math.max(1, (960 * image.height) / image.width);
    c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
  }, [image]);
  return <canvas ref={ref} />;
}
function App() {
  const [session, play] = useState<Session>(),
    [setup, show] = useState(true),
    [picture, choose] = useState<{ image: Picture; file?: File }>(),
    [grid, select] = useState("6×4"),
    [error, warn] = useState(""),
    [progress, count] = useState(0),
    [edgesOnly, setEdgesOnly] = useState(false),
    [frameComplete, setFrameComplete] = useState(false),
    [busy, wait] = useState(true);
  const base = useRef<HTMLCanvasElement>(null),
    top = useRef<HTMLCanvasElement>(null),
    input = useRef<HTMLInputElement>(null),
    board = useRef<ReturnType<typeof game> | null>(null),
    preview = useRef<HTMLDialogElement>(null);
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
      (groups, complete, filtered) => {
        setFrameComplete(complete);
        setEdgesOnly(filtered);
        count(Math.max(...groups.map((g) => g.ids.length)));
        if (first && !session.groups) {
          const { file, cols, rows, seed } = session;
          setMany([
            ["config", { file, cols, rows, seed }],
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
    );
    board.current = instance;
    return () => instance.destroy();
  }, [session]);
  async function upload(file?: File) {
    if (!file || busy) return;
    wait(true);
    warn("");
    try {
      const image = await decode(file);
      if (Math.max(image.width / image.height, image.height / image.width) > 10)
        throw Error();
      choose({ file, image });
    } catch {
      warn(
        "Не удалось открыть изображение. Выберите JPG, PNG или WebP с пропорциями до 10 к 1.",
      );
    } finally {
      wait(false);
    }
  }
  const [cols, rows] = grid.split("×").map(Number);
  const total = session ? session.cols * session.rows : 0;
  return (
    <>
      <header>
        <strong>
          <img src="./icon.svg" width="32" />
          Пазлы
          <small className="version">v{version}</small>
        </strong>
        {session && !setup && (
          <>
            <span title="Деталей в крупнейшей группе">
              {progress === total ? "Пазл собран!" : progress + " / " + total}
            </span>
            <button onClick={() => preview.current?.showModal()}>
              Образец
            </button>
            <button
              className="primary"
              onClick={() => {
                warn("");
                show(true);
              }}
            >
              Новая игра
            </button>
          </>
        )}
      </header>
      {session && (
        <main>
          <canvas ref={base} />
          <canvas ref={top} />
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
              title="Уменьшить"
              onClick={() => board.current?.zoom(0.8)}
            >
              −
            </button>
            <button onClick={() => board.current?.fit()}>Вместить</button>
            <button
              className="zoom-step"
              title="Увеличить"
              onClick={() => board.current?.zoom(1.25)}
            >
              +
            </button>
          </nav>
          <dialog ref={preview} onClick={() => preview.current?.close()}>
            <Preview image={session.image} />
          </dialog>
        </main>
      )}
      {setup && (
        <section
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
              <select value={grid} onChange={(e) => select(e.target.value)}>
                {[
                  "2×2",
                  "3×2",
                  "4×3",
                  "6×4",
                  "8×6",
                  "10×10",
                  "16×12",
                  "20×15",
                  "25×20",
                  "35×20",
                  "32×25",
                  "40×25",
                ].map((s) => {
                  const [a, b] = s.split("×").map(Number);
                  return (
                    <option key={s} value={s}>
                      {a} × {b} · {a * b} шт.
                    </option>
                  );
                })}
              </select>
            </label>
            <button
              disabled={busy || !picture}
              className="primary start"
              onClick={() => {
                if (picture) {
                  play({
                    ...picture,
                    cols,
                    rows,
                    seed: Math.floor(Math.random() * 2 ** 32),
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
      {error && (
        <aside role="alert" onClick={() => warn("")}>
          {error}
        </aside>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
