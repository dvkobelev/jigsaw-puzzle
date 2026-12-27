import { LibraryCard } from "./library-card";
import buttonsStyles from "../shared/buttons.module.css";
import galleryStyles from "./gallery.module.css";
import { useEffect } from "react";
import { partyDisplayPercent } from "../../library/storage/party-summary";
import type { GalleryImage, Party } from "../../library/storage/library";
import { GameIcon } from "../shared/icons";
import { AddImages } from "../import/add-images";
import {
  progressTarget,
  progressPercent,
  isPartyFinished,
} from "../../engine/board/progress";
import { useLibraryNavigation, type LibraryTab } from "./library-navigation";
import {
  imageSurpriseMode,
  formatMegapixels,
  type SurpriseMode,
} from "../../library/images/surprise";

export type { LibraryTab } from "./library-navigation";

export function LibraryScreen({
  images,
  parties,
  activeByImage,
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
  activeByImage: ReadonlyMap<string, Party>;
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
  const { viewportRef, tabsRef } = useLibraryNavigation(tab, setTab, busy);
  const activeParties = parties.filter((party) => !isPartyFinished(party));
  const completedParties = parties.filter(isPartyFinished);
  const completedImages = new Set(completedParties.map((p) => p.imageId));
  const readyToRemove = (image: GalleryImage) =>
    !image.builtin &&
    completedImages.has(image.id) &&
    !activeByImage.has(image.id);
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
    const percentage = partyDisplayPercent(party);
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
      <nav
        ref={tabsRef}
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
      <div
        ref={viewportRef}
        className={galleryStyles.libraryViewport}
        data-testid="library-viewport"
      >
        <div className={galleryStyles.librarySlides}>
          <div
            className={galleryStyles.libraryPanel}
            data-testid="library-panel"
            data-active={tab === "gallery"}
            inert={tab !== "gallery"}
            aria-label="Изображения"
          >
            <div className={galleryStyles.libraryContent}>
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
                {orderedImages.map((image) => {
                  const active = activeByImage.get(image.id);
                  return (
                    <LibraryCard
                      key={image.id}
                      image={image}
                      disabled={busy}
                      onOpen={() => onImage(image)}
                      completed={completedImages.has(image.id)}
                      progress={
                        active ? partyDisplayPercent(active) : undefined
                      }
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
                  );
                })}
              </div>
            </div>
          </div>
          <div
            className={galleryStyles.libraryPanel}
            data-testid="library-panel"
            data-active={tab === "parties"}
            inert={tab !== "parties"}
            aria-label="Партии"
          >
            <div className={galleryStyles.libraryContent}>
              {parties.length ? (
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
          </div>
        </div>
      </div>
    </section>
  );
}
