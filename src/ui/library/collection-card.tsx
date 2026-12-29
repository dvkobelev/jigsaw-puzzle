import type { collectionSummaries } from "../../library/images/collections";
import { GameIcon } from "../shared/icons";
import { Thumb } from "./library-card";
import styles from "./collection-card.module.css";
import galleryStyles from "./gallery.module.css";

type Summary = ReturnType<typeof collectionSummaries>[number];

export function CollectionCard({
  summary,
  disabled,
  onOpen,
}: {
  summary: Summary;
  disabled: boolean;
  onOpen: () => void;
}) {
  const { id, name, cover, total, completed } = summary;
  return (
    <div className={styles.stack} data-testid="collection-card">
      <button
        type="button"
        className={styles.card}
        data-testid={`collection-${id}`}
        disabled={disabled}
        onClick={onOpen}
      >
        <div className={galleryStyles.libraryThumb}>
          {cover ? (
            <Thumb key={cover.id} image={cover} />
          ) : (
            <div className={styles.empty}>
              <GameIcon name="folder" />
            </div>
          )}
        </div>
        <div className={styles.info}>
          <strong className={styles.title} title={name}>
            {name}
          </strong>
          <div className={styles.progressRow}>
            <div
              className={galleryStyles.partyProgress}
              role="progressbar"
              aria-label={`Собрано ${completed} из ${total}`}
              aria-valuenow={completed}
              aria-valuemin={0}
              aria-valuemax={Math.max(1, total)}
            >
              <span
                style={{
                  width: total ? (completed / total) * 100 + "%" : "0%",
                }}
              />
            </div>
            <small>
              {completed}/{total}
            </small>
          </div>
        </div>
      </button>
    </div>
  );
}
