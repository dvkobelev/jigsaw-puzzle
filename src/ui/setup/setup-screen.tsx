import { useState } from "react";
import { useAtomValue } from "jotai";
import { settings } from "../../app/settings/settings";
import { rotationGestureLabels } from "../shared/rotation-gesture-labels";
import { partyDisplayPercent } from "../../library/storage/party-summary";
import type { Picture } from "../../engine/game";
import type { GalleryImage, Party } from "../../library/storage/library";
import {
  imageSurpriseMode,
  formatApproximateSide,
} from "../../library/images/surprise";
import type { Grid, GridOption } from "./grid";
import { GridPicker } from "./grid-picker";
import { GameIcon } from "../shared/icons";
import { Preview } from "../shared/preview";
import buttonsStyles from "../shared/buttons.module.css";
import setupStyles from "./setup-screen.module.css";

export function SetupScreen({
  updating,
  busy,
  picture,
  resumeParty,
  onResume,
  chosen,
  grids,
  closePicture,
  select,
  onStart,
}: {
  updating: boolean;
  busy: boolean;
  picture: { image: Picture; item: GalleryImage };
  resumeParty?: Party;
  onResume: (party: Party) => void;
  chosen?: Grid;
  grids: GridOption[];
  closePicture: () => void;
  select: (value: string) => void;
  onStart: (rotation: boolean) => void;
}) {
  const [rotation, setRotation] = useState(false);
  const rotationGesture = useAtomValue(settings.rotationGesture);
  const [startNew, setStartNew] = useState(false);
  const suggested = startNew ? undefined : resumeParty;
  const previewGrid = suggested
    ? {
        cols: suggested.cols,
        rows: suggested.rows,
        count: suggested.cols * suggested.rows,
        value: `${suggested.cols}×${suggested.rows}`,
      }
    : chosen;
  const percentage = suggested ? partyDisplayPercent(suggested) : 0;
  return (
    <section
      inert={updating}
      className={setupStyles.setupScreen}
      aria-label={suggested ? "Продолжить игру" : "Новая игра"}
    >
      <article className={setupStyles.setupCard}>
        <div className={setupStyles.setupHeading}>
          <button
            type="button"
            className={setupStyles.setupBack}
            aria-label="Вернуться в галерею"
            disabled={busy}
            onClick={closePicture}
          >
            <GameIcon name="back" /> Галерея
          </button>
          <h1>{suggested ? "Продолжить игру?" : "Новая игра"}</h1>
        </div>
        <div
          className={[setupStyles.preview, setupStyles.setupPreview].join(" ")}
          data-testid="setup-preview"
        >
          <Preview
            image={picture.image}
            grid={previewGrid}
            surprise={imageSurpriseMode(picture.item)}
            surpriseNumber={picture.item.surpriseNumber}
          />
        </div>
        <div className={setupStyles.setupInfo} data-testid="setup-info">
          <strong title={picture.item.name}>{picture.item.name}</strong>
          <small>
            {imageSurpriseMode(picture.item) === "hidden"
              ? formatApproximateSide(picture.item.width, picture.item.height)
              : `${picture.image.width} × ${picture.image.height}`}
          </small>
        </div>
        {suggested ? (
          <div className={setupStyles.setupControls} data-testid="resume-party">
            <div className={setupStyles.resumeSummary}>
              <strong>Незавершённая игра</strong>
              <div className={setupStyles.resumeInfo}>
                <small>{suggested.cols * suggested.rows} деталей</small>
                <strong>{percentage}%</strong>
              </div>
              <div
                className={setupStyles.resumeProgress}
                role="progressbar"
                aria-label="Прогресс сохранённой игры"
                aria-valuenow={percentage}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: percentage + "%" }} />
              </div>
            </div>
            <div className={setupStyles.resumeActions}>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStartNew(true)}
              >
                Новая игра
              </button>
              <button
                type="button"
                disabled={busy}
                className={buttonsStyles.primary}
                onClick={() => onResume(suggested)}
              >
                Продолжить
              </button>
            </div>
          </div>
        ) : (
          <div className={setupStyles.setupControls}>
            <div className={setupStyles.gridPickerLabel}>
              Количество деталей
            </div>
            <GridPicker
              grids={grids}
              value={chosen?.value ?? ""}
              onChange={select}
            />
            <label className={setupStyles.rotationOption}>
              <input
                type="checkbox"
                checked={rotation}
                onChange={(e) => setRotation(e.target.checked)}
              />
              <span>
                Вращение деталей{" "}
                <small>{rotationGestureLabels[rotationGesture]}</small>
              </span>
            </label>
            <button
              disabled={busy || !chosen}
              className={[buttonsStyles.primary, buttonsStyles.start].join(" ")}
              onClick={() => onStart(rotation)}
            >
              Начать игру
            </button>
          </div>
        )}
      </article>
    </section>
  );
}
