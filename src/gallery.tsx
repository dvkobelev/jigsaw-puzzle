import { useEffect, useState } from "react";
import type { GalleryImage, Party } from "./library";
import { landscape } from "./scene";
import { GameIcon } from "./icons";
import { AddImages } from "./add-images";
import { progressTarget, progressPercent } from "./progress";
import {
  imageSurpriseMode,
  formatMegapixels,
  type SurpriseMode,
} from "./surprise";

export type LibraryTab = "gallery" | "parties";

let classicThumbnail: string | undefined;
function Thumb({ image }: { image: GalleryImage }) {
  if (imageSurpriseMode(image) === "hidden")
    return (
      <div
        className="surprise-placeholder"
        role="img"
        aria-label="Изображение скрыто"
      >
        <GameIcon name="puzzle" />
      </div>
    );
  return <ImageThumb image={image} />;
}
function ImageThumb({ image }: { image: GalleryImage }) {
  const [url, setUrl] = useState(image.thumbSource);
  useEffect(() => {
    if (image.thumbSource) {
      setUrl(image.thumbSource);
    } else if (image.thumbnail) {
      const objectUrl = URL.createObjectURL(image.thumbnail);
      setUrl(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    } else {
      classicThumbnail ??= landscape(0.4).toDataURL("image/webp", 0.83);
      setUrl(classicThumbnail);
    }
  }, [image]);
  return url ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      className={
        image.surpriseNumber !== undefined ? "surprise-mosaic" : undefined
      }
    />
  ) : null;
}

export function LibraryScreen({
  images,
  parties,
  tab,
  setTab,
  busy,
  surprise,
  onSurpriseChange,
  onImport,
  onImage,
  onParty,
  onDeleteImage,
  onDeleteParty,
}: {
  images: GalleryImage[];
  parties: Party[];
  tab: LibraryTab;
  setTab: (tab: LibraryTab) => void;
  busy: boolean;
  surprise: SurpriseMode;
  onSurpriseChange: (value: SurpriseMode) => void;
  onImport: (files: File[]) => void;
  onImage: (image: GalleryImage) => void;
  onParty: (party: Party) => void;
  onDeleteImage: (image: GalleryImage) => void;
  onDeleteParty: (party: Party) => void;
}) {
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (busy || document.querySelector('[role="dialog"]')) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.matches("input,textarea"))
      )
        return;
      const files = Array.from(event.clipboardData?.items ?? [])
        .filter(
          (item) => item.kind === "file" && item.type.startsWith("image/"),
        )
        .map((item) => item.getAsFile())
        .filter((file): file is File => !!file);
      if (!files.length) return;
      event.preventDefault();
      setTab("gallery");
      onImport(files);
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [busy, onImport, setTab]);
  // Names reflect the randomized import order, not IndexedDB's key order.
  const orderedImages = [
    ...images.filter((image) => image.surpriseNumber === undefined),
    ...images
      .filter((image) => image.surpriseNumber !== undefined)
      .sort((a, b) => a.surpriseNumber! - b.surpriseNumber!),
  ];
  const isFinished = (party: Party) =>
    party.progress >= progressTarget(party.cols * party.rows);
  const activeParties = parties.filter((party) => !isFinished(party));
  const completedParties = parties.filter(isFinished);
  function renderParty(party: Party) {
    const image = images.find((i) => i.id === party.imageId);
    const total = party.cols * party.rows,
      target = progressTarget(total),
      finished = isFinished(party);
    const exactPercentage = progressPercent(party.progress, total);
    const percentage = finished
      ? 100
      : Math.min(99, Math.round(exactPercentage));
    return (
      <div className="library-card" key={party.id}>
        <button
          type="button"
          className="library-card-main"
          disabled={busy || !image}
          onClick={() => onParty(party)}
        >
          <div className="library-thumb">
            {image && <Thumb image={image} />}
          </div>
          <div className="library-card-info">
            <strong title={image?.name}>
              {image?.name ?? "Изображение недоступно"}
            </strong>
            <small>
              {total} деталей · {finished ? "Собрано" : percentage + "%"}
            </small>
            <div
              className="party-progress"
              role="progressbar"
              aria-label="Прогресс сборки"
              aria-valuenow={party.progress}
              aria-valuemin={0}
              aria-valuemax={target}
            >
              <span style={{ width: exactPercentage + "%" }} />
            </div>
            <small>
              {new Date(party.updatedAt).toLocaleDateString("ru-RU")}
            </small>
          </div>
        </button>
        <button
          className="library-delete"
          type="button"
          title="Удалить партию"
          aria-label={`Удалить партию: ${image?.name ?? ""}, ${total} деталей`}
          disabled={busy}
          onClick={() => onDeleteParty(party)}
        >
          <GameIcon name="delete" />
        </button>
      </div>
    );
  }
  return (
    <section
      className="library-screen"
      aria-label="Библиотека пазлов"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!busy) {
          setTab("gallery");
          onImport(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <div className="library-content">
        <nav className="library-tabs" aria-label="Разделы библиотеки">
          <button
            aria-pressed={tab === "gallery"}
            onClick={() => setTab("gallery")}
          >
            Галерея
          </button>
          <button
            aria-pressed={tab === "parties"}
            onClick={() => setTab("parties")}
          >
            Мои партии
          </button>
        </nav>
        {tab === "gallery" ? (
          <>
            <div className="library-grid">
              <AddImages
                busy={busy}
                surprise={surprise}
                onSurpriseChange={onSurpriseChange}
                onImport={onImport}
              />
              {orderedImages.map((image) => (
                <div className="library-card" key={image.id}>
                  <button
                    type="button"
                    className="library-card-main"
                    disabled={busy}
                    onClick={() => onImage(image)}
                  >
                    <div className="library-thumb">
                      <Thumb image={image} />
                    </div>
                    <div className="library-card-info">
                      <strong title={image.name}>{image.name}</strong>
                      <small>
                        {imageSurpriseMode(image) === "hidden"
                          ? formatMegapixels(image.width, image.height)
                          : `${image.width} × ${image.height}`}
                      </small>
                    </div>
                  </button>
                  {!image.builtin && (
                    <button
                      className="library-delete"
                      type="button"
                      title="Удалить изображение"
                      aria-label={`Удалить ${image.name}`}
                      disabled={busy}
                      onClick={() => onDeleteImage(image)}
                    >
                      <GameIcon name="delete" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : parties.length ? (
          <>
            {activeParties.length > 0 && (
              <div className="library-grid">
                {activeParties.map(renderParty)}
              </div>
            )}
            {completedParties.length > 0 && (
              <section
                className="completed-parties"
                aria-label="Завершённые партии"
              >
                <h2>Завершённые</h2>
                <div className="library-grid">
                  {completedParties.map(renderParty)}
                </div>
              </section>
            )}
          </>
        ) : (
          <div className="library-empty">
            <GameIcon name="edges" />
            <p>Пока нет партий</p>
            <button className="primary" onClick={() => setTab("gallery")}>
              Выбрать изображение
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
