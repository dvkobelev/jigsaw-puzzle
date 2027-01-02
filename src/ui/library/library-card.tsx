import { useEffect, useState, type ReactNode } from "react";
import type { GalleryImage } from "../../library/storage/library";
import { landscape } from "../../library/images/scene";
import { imageSurpriseMode } from "../../library/images/surprise";
import { GameIcon } from "../shared/icons";
import { SurpriseAnimal } from "../shared/surprise-animal";
import galleryStyles from "./gallery.module.css";

let classicThumbnail: string | undefined;
export function Thumb({ image }: { image: GalleryImage }) {
  if (
    imageSurpriseMode(image) === "hidden" &&
    image.surpriseNumber !== undefined
  )
    return (
      <div
        className={galleryStyles.surprisePlaceholder}
        data-testid="surprise-placeholder"
        role="img"
        aria-label="Изображение скрыто"
      >
        <SurpriseAnimal surpriseNumber={image.surpriseNumber} />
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
      draggable={false}
      data-testid={
        image.surpriseNumber !== undefined ? "surprise-mosaic" : undefined
      }
      loading="lazy"
      decoding="async"
      className={
        image.surpriseNumber !== undefined
          ? galleryStyles.surpriseMosaic
          : undefined
      }
    />
  ) : null;
}

export function LibraryCard({
  image,
  disabled,
  onOpen,
  children,
  completed,
  progress,
  remove,
}: {
  image?: GalleryImage;
  disabled: boolean;
  onOpen: () => void;
  children: ReactNode;
  completed?: boolean;
  progress?: number;
  remove?: { title: string; label: string; onClick: () => void };
}) {
  return (
    <div className={galleryStyles.libraryCard} data-testid="library-card">
      <button
        type="button"
        className={galleryStyles.libraryCardMain}
        data-testid="library-card-main"
        disabled={disabled || !image}
        onClick={onOpen}
      >
        <div className={galleryStyles.libraryThumb}>
          {image && <Thumb image={image} />}
        </div>
        <div className={galleryStyles.libraryCardInfo}>
          <strong title={image?.name}>
            {image?.name ?? "Изображение недоступно"}
          </strong>
          {children}
        </div>
      </button>
      {progress !== undefined ? (
        <span
          className={galleryStyles.libraryProgressMark}
          role="img"
          aria-label={`Прогресс последней игры: ${progress}%`}
          title={`Прогресс последней игры: ${progress}%`}
          data-testid="library-progress-badge"
        >
          {progress}%
        </span>
      ) : (
        completed && (
          <span
            className={galleryStyles.libraryCompletedMark}
            role="img"
            aria-label="Уже собрано"
            title="Есть завершённые игры"
          >
            <GameIcon name="done" />
          </span>
        )
      )}
      {remove && (
        <button
          className={galleryStyles.libraryDelete}
          data-testid="library-delete"
          type="button"
          title={remove.title}
          aria-label={remove.label}
          disabled={disabled}
          onClick={remove.onClick}
        >
          <GameIcon name="delete" />
        </button>
      )}
    </div>
  );
}
