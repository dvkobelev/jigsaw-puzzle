import type { Picture } from "../../engine/game";
import type { GalleryImage } from "../../library/storage/library";
import {
  imageSurpriseMode,
  formatMegapixels,
} from "../../library/images/surprise";
import type { Grid } from "./grid";
import { GridPicker } from "./grid-picker";
import { GameIcon } from "../shared/icons";
import { Preview } from "../shared/preview";
import buttonsStyles from "../shared/buttons.module.css";
import setupStyles from "./setup-screen.module.css";

export function SetupScreen({
  updating,
  busy,
  picture,
  chosen,
  grids,
  closePicture,
  select,
  onStart,
}: {
  updating: boolean;
  busy: boolean;
  picture: { image: Picture; item: GalleryImage };
  chosen?: Grid;
  grids: Grid[];
  closePicture: () => void;
  select: (value: string) => void;
  onStart: () => void;
}) {
  return (
    <section
      inert={updating}
      className={setupStyles.setupScreen}
      aria-label="Новая партия"
    >
      <article className={setupStyles.setupCard}>
        <div className={setupStyles.setupHeading}>
          <button
            type="button"
            className={setupStyles.setupBack}
            aria-label="Вернуться в галерею"
            onClick={closePicture}
          >
            <GameIcon name="back" /> Галерея
          </button>
          <h1>Новая партия</h1>
        </div>
        <div
          className={[setupStyles.preview, setupStyles.setupPreview].join(" ")}
          data-testid="setup-preview"
        >
          <Preview
            image={picture.image}
            grid={chosen}
            surprise={imageSurpriseMode(picture.item)}
          />
        </div>
        <div className={setupStyles.setupInfo} data-testid="setup-info">
          <strong title={picture.item.name}>{picture.item.name}</strong>
          <small>
            {imageSurpriseMode(picture.item) === "hidden"
              ? formatMegapixels(picture.item.width, picture.item.height)
              : `${picture.image.width} × ${picture.image.height}`}
          </small>
        </div>
        <div className={setupStyles.setupControls}>
          <div className={setupStyles.gridPickerLabel}>Количество деталей</div>
          <GridPicker
            grids={grids}
            value={chosen?.value ?? ""}
            onChange={select}
          />
          <button
            disabled={busy || !chosen}
            className={[buttonsStyles.primary, buttonsStyles.start].join(" ")}
            onClick={onStart}
          >
            Начать игру
          </button>
        </div>
      </article>
    </section>
  );
}
