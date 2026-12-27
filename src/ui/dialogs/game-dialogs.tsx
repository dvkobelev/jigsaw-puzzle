import { ConfirmDialog } from "../shared/confirm-dialog";
import dialogLayoutStyles from "../shared/dialog-layout.module.css";
import type { RefObject } from "react";
import type { Picture } from "../../engine/game";
import type { GalleryImage, Party } from "../../library/storage/library";
import type { useAppUpdate } from "../../app/pwa/update";
import { formatPlayTime } from "../../app/session/play-time";
import { Modal } from "../shared/modal";
import { Preview } from "../shared/preview";
import buttonsStyles from "../shared/buttons.module.css";
import dialogsStyles from "./game-dialogs.module.css";

export type DeleteTarget =
  { type: "image"; item: GalleryImage } | { type: "party"; item: Party };
export type GameModal =
  "settings" | "restart" | "preview" | "complete" | "update" | null;

export function GameDialogs({
  deleteTarget,
  busy,
  onCancelDelete,
  confirmDelete,
  menuTrigger,
  session,
  result,
  modal,
  onClose,
  previewTrigger,
  onChooseAnother,
  restartGame,
  updater,
  updating,
  applyUpdate,
}: {
  deleteTarget: DeleteTarget | null;
  busy: boolean;
  onCancelDelete: () => void;
  confirmDelete: (target: DeleteTarget) => Promise<void>;
  menuTrigger: RefObject<HTMLButtonElement | null>;
  session?: { image: Picture; surprise?: boolean };
  result?: Party;
  modal: GameModal;
  onClose: () => void;
  previewTrigger: RefObject<HTMLButtonElement | null>;
  onChooseAnother: () => void;
  restartGame: () => void;
  updater: ReturnType<typeof useAppUpdate>;
  updating: boolean;
  applyUpdate: () => Promise<void>;
}) {
  return (
    <>
      <ConfirmDialog
        open={!!deleteTarget}
        busy={busy}
        title={
          deleteTarget?.type === "image"
            ? "Удалить изображение?"
            : "Удалить партию?"
        }
        description={
          deleteTarget?.type === "image"
            ? "Изображение и его завершённые партии будут удалены из локальной галереи."
            : "Прогресс этой партии будет удалён. Изображение останется в галерее."
        }
        confirmLabel="Удалить"
        onCancel={onCancelDelete}
        onConfirm={() => deleteTarget && void confirmDelete(deleteTarget)}
        returnFocus={menuTrigger}
      />
      {session && !session.surprise && (
        <Modal
          open={modal === "preview"}
          onOpenChange={(open) => !open && onClose()}
          title="Образец"
          className={dialogsStyles.imageDialog}
          returnFocus={previewTrigger}
        >
          <Preview image={session.image} />
        </Modal>
      )}
      {session && result && (
        <Modal
          open={modal === "complete"}
          onOpenChange={(open) => !open && onClose()}
          title="Пазл собран!"
          className={dialogsStyles.completionDialog}
          returnFocus={menuTrigger}
        >
          <div className={dialogsStyles.completionPicture}>
            <Preview image={session.image} label="Собранное изображение" />
          </div>
          <div className={dialogsStyles.completionStats}>
            <div>
              <small>Деталей</small>
              <strong>{result.cols * result.rows}</strong>
            </div>
            <div>
              <small>
                {result.timePartial && result.elapsedMs !== undefined
                  ? "Время с обновления"
                  : "Время игры"}
              </small>
              <strong>
                {result.elapsedMs === undefined
                  ? "Нет данных"
                  : formatPlayTime(result.elapsedMs)}
              </strong>
            </div>
          </div>
          <button
            type="button"
            className={[buttonsStyles.primary, buttonsStyles.start].join(" ")}
            onClick={() => onChooseAnother()}
          >
            Выбрать другое изображение
          </button>
        </Modal>
      )}
      <ConfirmDialog
        open={modal === "restart"}
        title="Начать заново?"
        description="Текущая сборка будет сброшена. Изображение и форма деталей останутся прежними."
        confirmLabel="Начать заново"
        onCancel={onClose}
        onConfirm={restartGame}
        returnFocus={menuTrigger}
      />
      <Modal
        open={modal === "update"}
        onOpenChange={(open) => !open && !updating && onClose()}
        title="Обновление игры"
        className={[
          dialogLayoutStyles.compactDialog,
          dialogsStyles.updateDialog,
        ].join(" ")}
        returnFocus={menuTrigger}
      >
        <p role="status">
          {updating
            ? "Установка обновления…"
            : updater.available
              ? "Доступна новая версия. Текущая партия и изображения сохранятся."
              : updater.checking
                ? "Проверка обновлений…"
                : updater.message}
        </p>
        <div className={dialogLayoutStyles.dialogActions}>
          <button type="button" disabled={updating} onClick={() => onClose()}>
            Закрыть
          </button>
          {updater.available ? (
            <button
              type="button"
              className={buttonsStyles.primary}
              disabled={updating || busy}
              onClick={() => void applyUpdate()}
            >
              Обновить
            </button>
          ) : (
            <button
              type="button"
              className={buttonsStyles.primary}
              disabled={updater.checking}
              onClick={() => void updater.check()}
            >
              Проверить
            </button>
          )}
        </div>
        {updater.available && updater.message && (
          <small>{updater.message}</small>
        )}
      </Modal>
    </>
  );
}
