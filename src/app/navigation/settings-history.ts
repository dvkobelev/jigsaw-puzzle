const settingsKey = "__jigsawSettings";

type SettingsHistory = Pick<History, "state" | "pushState" | "back">;

export function isSettingsEntry(state: unknown): boolean {
  return (
    !!state &&
    typeof state === "object" &&
    (state as Record<string, unknown>)[settingsKey] === true
  );
}

// One same-document history entry for the settings dialog. Browser Back and
// every UI close use the same path; Forward can reopen the dialog.
export function settingsHistory(
  history: SettingsHistory,
  setOpen: (open: boolean) => void,
) {
  let backing = false;
  return {
    open() {
      if (backing) return;
      if (!isSettingsEntry(history.state)) {
        try {
          const state = history.state;
          history.pushState(
            {
              ...(state && typeof state === "object" ? state : {}),
              [settingsKey]: true,
            },
            "",
          );
        } catch {
          // A restricted browser can still open and close settings locally.
        }
      }
      setOpen(true);
    },
    close() {
      if (backing) return;
      if (isSettingsEntry(history.state)) {
        try {
          backing = true;
          history.back();
          return;
        } catch {
          backing = false;
        }
      }
      setOpen(false);
    },
    pop(state: unknown) {
      backing = false;
      setOpen(isSettingsEntry(state));
    },
  };
}
