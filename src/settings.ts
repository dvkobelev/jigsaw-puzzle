import { atom } from "jotai/vanilla";
import { atomWithStorage } from "jotai/vanilla/utils";
import { defaultBackground, validBackground } from "./colors";
import { validTouchTolerance, validMouseTolerance } from "./hit";
import { validSnapTolerance } from "./assembly";
import { validPocketMode, validPocketWidth, validPocketSize } from "./pocket";
import { validRasterQuality, validRasterBudget } from "./raster";
import { validSurpriseMode } from "./surprise";

export const settingsWriteErrors = atom(0);

// Existing releases stored plain strings rather than JSON. Keep those keys and
// their encoding, including the legacy boolean surprise preference.
function settingAtom<T>(key: string, decode: (raw: string | null) => T) {
  const stored = atomWithStorage<T>(
    key,
    decode(null),
    {
      getItem(key, initialValue) {
        try {
          return decode(localStorage.getItem(key));
        } catch {
          return initialValue;
        }
      },
      setItem(key, value) {
        localStorage.setItem(key, String(value));
      },
      removeItem(key) {
        localStorage.removeItem(key);
      },
    },
    { getOnInit: true },
  );
  return atom(
    (get) => get(stored),
    (_get, set, next: T) => {
      try {
        set(stored, next);
      } catch {
        // atomWithStorage updates the memory value before writing to storage.
        // Keep the settings usable even when localStorage is unavailable.
        set(settingsWriteErrors, (count) => count + 1);
      }
    },
  );
}

function numberSettingAtom(key: string, validate: (value: unknown) => number) {
  return settingAtom(key, (raw) =>
    validate(raw === null ? undefined : Number(raw)),
  );
}

export const settings = {
  surpriseImport: settingAtom("surpriseImport", validSurpriseMode),
  background: settingAtom("background", (raw) =>
    validBackground(raw) ? raw : defaultBackground,
  ),
  touchTolerance: numberSettingAtom("touchTolerance", validTouchTolerance),
  mouseTolerance: numberSettingAtom("mouseTolerance", validMouseTolerance),
  snapTolerance: numberSettingAtom("snapTolerance", validSnapTolerance),
  pocketEnabled: settingAtom("pocketEnabled", (raw) => raw !== "false"),
  pocketMode: settingAtom("pocketMode", validPocketMode),
  legacyPocketWidth: numberSettingAtom("pocketWidth", validPocketWidth),
  pocketColumns: numberSettingAtom("pocketColumns", (value) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.max(1, Math.min(20, Math.round(value)))
      : 0,
  ),
  pocketSize: numberSettingAtom("pocketSize", validPocketSize),
  rasterQuality: numberSettingAtom("rasterQuality", validRasterQuality),
  rasterBudget: numberSettingAtom("rasterBudget", validRasterBudget),
};
