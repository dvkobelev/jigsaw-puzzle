import buttonsStyles from "../shared/buttons.module.css";
import importsStyles from "./add-images.module.css";
import { useEffect, useRef, useState } from "react";
import { Modal } from "../shared/modal";
import { GameIcon } from "../shared/icons";
import {
  clipboardImages,
  imageFromUrl,
  isImageFile,
} from "../../library/import/image-import";
import {
  validSurpriseMode,
  type SurpriseMode,
} from "../../library/images/surprise";

export function AddImages({
  busy,
  surprise,
  onSurpriseChange,
  onImport,
}: {
  busy: boolean;
  surprise: SurpriseMode;
  onSurpriseChange: (value: SurpriseMode) => void;
  onImport: (files: File[]) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (folderInput.current)
      folderInput.current.setAttribute("webkitdirectory", "");
  }, []);
  const close = () => {
    setOpen(false);
    setError("");
    setUrl("");
  };
  function accept(files: File[]) {
    if (!files.length) {
      setError("Нет изображений для добавления.");
      return;
    }
    close();
    onImport(files);
  }
  async function paste() {
    setLoading(true);
    setError("");
    try {
      accept(await clipboardImages());
    } catch (e) {
      setError(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Не удалось прочитать буфер. Попробуйте Ctrl+V в галерее.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function fromUrl() {
    setLoading(true);
    setError("");
    try {
      accept([await imageFromUrl(url)]);
    } catch {
      setError(
        "Не удалось добавить изображение. Нужна прямая ссылка, доступная для загрузки из браузера (CORS).",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <input
        hidden
        ref={fileInput}
        data-testid="image-file-input"
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) accept(files);
        }}
      />
      <input
        hidden
        ref={folderInput}
        data-testid="image-folder-input"
        type="file"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).filter(isImageFile);
          e.target.value = "";
          accept(files);
        }}
      />
      <button
        ref={trigger}
        type="button"
        className={importsStyles.addImage}
        data-testid="add-image"
        aria-label={busy ? "Подождите…" : "Добавить изображения"}
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        <GameIcon name="new" />
        <span>{busy ? "Подождите…" : "Добавить изображения"}</span>
        {surprise !== "none" && !busy && (
          <small>
            {surprise === "hidden"
              ? "Сюрприз без подсказок"
              : "Сюрприз с мозаикой"}
          </small>
        )}
      </button>
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!value && !loading) close();
        }}
        title="Добавить изображения"
        className={importsStyles.importDialog}
        returnFocus={trigger}
      >
        <label className={importsStyles.importSurprise}>
          <span>Режим импорта</span>
          <select
            value={surprise}
            onChange={(e) =>
              onSurpriseChange(validSurpriseMode(e.target.value))
            }
            disabled={loading || busy}
          >
            <option value="none">Обычные изображения</option>
            <option value="mosaic">Сюрприз с мозаикой</option>
            <option value="hidden">Сюрприз без подсказок</option>
          </select>
        </label>
        <div className={importsStyles.importOptions}>
          <button
            type="button"
            disabled={loading || busy}
            onClick={() => fileInput.current?.click()}
          >
            Выбрать файлы
          </button>
          <button
            type="button"
            disabled={loading || busy}
            onClick={() => folderInput.current?.click()}
          >
            Выбрать папку
          </button>
          <button type="button" disabled={loading || busy} onClick={paste}>
            Вставить из буфера обмена
          </button>
        </div>
        <form
          className={importsStyles.importUrl}
          onSubmit={(e) => {
            e.preventDefault();
            if (!loading && !busy) void fromUrl();
          }}
        >
          <label htmlFor="image-url">Прямая ссылка на изображение</label>
          <input
            id="image-url"
            type="url"
            required
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className={buttonsStyles.primary}
            disabled={!url.trim() || loading || busy}
          >
            {loading ? "Подождите…" : "Добавить по ссылке"}
          </button>
        </form>
        {error && (
          <p className={importsStyles.importError} role="alert">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
