import { useEffect, useRef, useState } from "react";
import { Modal } from "./modal";
import { GameIcon } from "./icons";
import { clipboardImages, imageFromUrl, isImageFile } from "./image-import";

export function AddImages({
  busy,
  surprise,
  onSurpriseChange,
  onImport,
}: {
  busy: boolean;
  surprise: boolean;
  onSurpriseChange: (value: boolean) => void;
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
        className="image-file-input"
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
        className="image-folder-input"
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
        className="add-image"
        aria-label={busy ? "Подождите…" : "Добавить изображения"}
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        <GameIcon name="new" />
        <span>{busy ? "Подождите…" : "Добавить изображения"}</span>
        {surprise && !busy && <small>Режим сюрприза</small>}
      </button>
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!value && !loading) close();
        }}
        title="Добавить изображения"
        className="import-dialog"
        returnFocus={trigger}
      >
        <label className="import-surprise">
          <input
            type="checkbox"
            checked={surprise}
            onChange={(e) => onSurpriseChange(e.target.checked)}
            disabled={loading || busy}
          />
          <span>
            Пазл-сюрприз
            <small>Изображение видно только после сборки.</small>
          </span>
        </label>
        <div className="import-options">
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
          className="import-url"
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
            className="primary"
            disabled={!url.trim() || loading || busy}
          >
            {loading ? "Подождите…" : "Добавить по ссылке"}
          </button>
        </form>
        {error && (
          <p className="import-error" role="alert">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
