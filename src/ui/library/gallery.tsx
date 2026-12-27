import { LibraryCard } from "./library-card";
import buttonsStyles from "../shared/buttons.module.css";
import galleryStyles from "./gallery.module.css";
import { useEffect, useRef } from "react";
import type { GalleryImage, Party } from "../../library/storage/library";
import { GameIcon } from "../shared/icons";
import { AddImages } from "../import/add-images";
import {
  progressTarget,
  progressPercent,
  isPartyFinished,
} from "../../engine/board/progress";
import {
  isLibrarySwipe,
  swipeLibraryTab,
  type LibraryTab,
} from "./library-navigation";
import {
  imageSurpriseMode,
  formatMegapixels,
  type SurpriseMode,
} from "../../library/images/surprise";

export type { LibraryTab } from "./library-navigation";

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
  const swipe = useRef<{
    id: number;
    x: number;
    y: number;
    tab: LibraryTab;
  } | null>(null);
  const suppressClick = useRef(false);
  const activeParties = parties.filter((party) => !isPartyFinished(party));
  const completedParties = parties.filter(isPartyFinished);
  const completedImages = new Set(completedParties.map((p) => p.imageId));
  const activeImages = new Set(activeParties.map((p) => p.imageId));
  const readyToRemove = (image: GalleryImage) =>
    !image.builtin &&
    completedImages.has(image.id) &&
    !activeImages.has(image.id);
  // Names reflect the randomized import order, not IndexedDB's key order.
  const orderedImages = [
    ...images.filter((image) => image.surpriseNumber === undefined),
    ...images
      .filter((image) => image.surpriseNumber !== undefined)
      .sort((a, b) => a.surpriseNumber! - b.surpriseNumber!),
  ].sort((a, b) => Number(readyToRemove(b)) - Number(readyToRemove(a)));
  function renderParty(party: Party) {
    const image = images.find((i) => i.id === party.imageId);
    const total = party.cols * party.rows,
      target = progressTarget(total),
      finished = isPartyFinished(party);
    const exactPercentage = progressPercent(party.progress, total);
    const percentage = finished
      ? 100
      : Math.min(99, Math.round(exactPercentage));
    return (
      <LibraryCard
        key={party.id}
        image={image}
        disabled={busy}
        onOpen={() => onParty(party)}
        remove={{
          title: "Удалить партию",
          label: `Удалить партию: ${image?.name ?? ""}, ${total} деталей`,
          onClick: () => onDeleteParty(party),
        }}
      >
        <small>
          {total} деталей · {finished ? "Собрано" : percentage + "%"}
        </small>
        <div
          className={galleryStyles.partyProgress}
          role="progressbar"
          aria-label="Прогресс сборки"
          aria-valuenow={party.progress}
          aria-valuemin={0}
          aria-valuemax={target}
        >
          <span style={{ width: exactPercentage + "%" }} />
        </div>
        <small>{new Date(party.updatedAt).toLocaleDateString("ru-RU")}</small>
      </LibraryCard>
    );
  }
  return (
    <section
      className={galleryStyles.libraryScreen}
      data-testid="library-screen"
      aria-label="Библиотека пазлов"
      onPointerDownCapture={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return;
        suppressClick.current = false;
        if (
          busy ||
          e.pointerType !== "touch" ||
          !e.isPrimary ||
          document.querySelector('[role="dialog"]')
        ) {
          swipe.current = null;
          return;
        }
        swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, tab };
      }}
      onPointerCancelCapture={() => {
        swipe.current = null;
      }}
      onPointerUpCapture={(e) => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || start.id !== e.pointerId || busy || start.tab !== tab)
          return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (!isLibrarySwipe(dx, dy)) return;
        suppressClick.current = true;
        const next = swipeLibraryTab(tab, dx, dy);
        if (next !== tab) {
          e.currentTarget.scrollTop = 0;
          setTab(next);
        }
      }}
      onClickCapture={(e) => {
        if (!suppressClick.current || e.detail === 0) return;
        suppressClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragStart={(e) => e.preventDefault()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);
        if (!busy && files.length) {
          setTab("gallery");
          onImport(files);
        }
      }}
    >
      <div className={galleryStyles.libraryContent}>
        <nav
          className={galleryStyles.libraryTabs}
          aria-label="Разделы библиотеки"
        >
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
            <div
              className={galleryStyles.libraryGrid}
              data-testid="library-grid"
            >
              <AddImages
                busy={busy}
                surprise={surprise}
                onSurpriseChange={onSurpriseChange}
                onImport={onImport}
              />
              {orderedImages.map((image) => (
                <LibraryCard
                  key={image.id}
                  image={image}
                  disabled={busy}
                  onOpen={() => onImage(image)}
                  completed={completedImages.has(image.id)}
                  remove={
                    image.builtin
                      ? undefined
                      : {
                          title: "Удалить изображение",
                          label: `Удалить ${image.name}`,
                          onClick: () => onDeleteImage(image),
                        }
                  }
                >
                  <small>
                    {imageSurpriseMode(image) === "hidden"
                      ? formatMegapixels(image.width, image.height)
                      : `${image.width} × ${image.height}`}
                  </small>
                </LibraryCard>
              ))}
            </div>
          </>
        ) : parties.length ? (
          <>
            {activeParties.length > 0 && (
              <div
                className={galleryStyles.libraryGrid}
                data-testid="library-grid"
              >
                {activeParties.map(renderParty)}
              </div>
            )}
            {completedParties.length > 0 && (
              <section
                className={galleryStyles.completedParties}
                aria-label="Завершённые партии"
              >
                <h2>Завершённые</h2>
                <div
                  className={galleryStyles.libraryGrid}
                  data-testid="library-grid"
                >
                  {completedParties.map(renderParty)}
                </div>
              </section>
            )}
          </>
        ) : (
          <div className={galleryStyles.libraryEmpty}>
            <GameIcon name="edges" />
            <p>Пока нет партий</p>
            <button
              className={buttonsStyles.primary}
              onClick={() => setTab("gallery")}
            >
              Выбрать изображение
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
