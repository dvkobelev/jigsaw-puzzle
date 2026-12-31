import { ChevronRight } from "lucide-react";
import { partyDisplayPercent } from "../../library/storage/party-summary";
import type { GalleryImage, Party } from "../../library/storage/library";
import { Thumb } from "./library-card";
import styles from "./resume-party.module.css";

export function ResumeParty({
  party,
  image,
  onResume,
}: {
  party: Party;
  image: GalleryImage;
  onResume: () => void;
}) {
  const percent = partyDisplayPercent(party);
  return (
    <div className={styles.footer}>
      <button
        type="button"
        className={styles.card}
        data-testid="continue-last-party"
        aria-label={`Продолжить партию: ${image.name}, ${party.cols * party.rows} деталей, ${percent}%`}
        onClick={onResume}
      >
        <div className={styles.thumb}>
          <Thumb image={image} />
        </div>
        <div className={styles.info}>
          <strong>Продолжить игру</strong>
          <small>
            {image.name} · {party.cols * party.rows} деталей · {percent}%
          </small>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Прогресс последней партии"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: percent + "%" }} />
          </div>
        </div>
        <ChevronRight className={styles.arrow} size={22} aria-hidden="true" />
      </button>
    </div>
  );
}
