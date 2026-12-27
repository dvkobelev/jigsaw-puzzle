import type { RefObject } from "react";
import { Modal } from "./modal";
import buttonsStyles from "./buttons.module.css";
import styles from "./dialog-layout.module.css";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  onCancel,
  onConfirm,
  returnFocus,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onOpenChange={(open) => !open && !busy && onCancel()}
      className={styles.compactDialog}
      returnFocus={returnFocus}
    >
      <div className={styles.dialogActions}>
        <button type="button" disabled={busy} onClick={onCancel}>
          Отмена
        </button>
        <button
          type="button"
          disabled={busy}
          className={buttonsStyles.primary}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
