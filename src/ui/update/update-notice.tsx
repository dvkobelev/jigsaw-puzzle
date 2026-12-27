import updateStyles from "./update-notice.module.css";

export function UpdateNotice({
  updating,
  message,
  onUpdate,
  onDismiss,
}: {
  updating: boolean;
  message: string;
  onUpdate: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className={updateStyles.updateNotice}
      data-testid="update-notice"
      role="status"
    >
      {updating ? "Установка обновления…" : message || "Доступно обновление"}
      {!updating && (
        <>
          <button type="button" onClick={onUpdate}>
            Обновить
          </button>
          <button
            type="button"
            aria-label="Отложить обновление"
            onClick={onDismiss}
          >
            ×
          </button>
        </>
      )}
    </div>
  );
}
