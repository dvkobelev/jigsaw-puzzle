import { atom } from "jotai/vanilla";
import { atomWithStorage } from "jotai/vanilla/utils";
import {
  defaultBackground,
  validBackground,
} from "../../engine/rendering/colors";
import {
  validTouchTolerance,
  validMouseTolerance,
} from "../../engine/input/hit";
import {
  validSnapTolerance,
  validAngleTolerance,
} from "../../engine/board/assembly";
import {
  validPocketMode,
  validPocketWidth,
  validPocketSize,
  pocketBaseScale,
  defaultPocketSize,
} from "../../engine/pocket/pocket";
import {
  validRasterQuality,
  validRasterTarget,
  validRasterBudget,
} from "../../engine/rendering/raster";
import { validRenderQuality } from "../../engine/rendering/display";
import { validSurpriseMode } from "../../library/images/surprise";
import { validRotationGesture } from "../../engine/input/double-tap";
import { validEdgeGuard } from "./edge-guard";
import { validOverlapEffect } from "../../engine/rendering/piece-shadow";

export const settingsWriteErrors = atom(0);

// Existing releases stored plain strings rather than JSON. Keep those keys and
// their encoding, including the legacy boolean surprise preference.
function settingAtom<T>(
  key: string,
  decode: (raw: string | null) => T,
  normalize: (value: T) => T = (value) => value,
) {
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
        set(stored, normalize(next));
      } catch {
        // atomWithStorage updates the memory value before writing to storage.
        // Keep the settings usable even when localStorage is unavailable.
        set(settingsWriteErrors, (count) => count + 1);
      }
    },
  );
}

function numberSettingAtom(
  key: string,
  validate: (value: unknown) => number,
  validateWrite = true,
) {
  return settingAtom(
    key,
    (raw) => validate(raw === null ? undefined : Number(raw)),
    validateWrite ? validate : undefined,
  );
}

export const settings = {
  surpriseImport: settingAtom("surpriseImport", validSurpriseMode),
  background: settingAtom("background", (raw) =>
    validBackground(raw) ? raw : defaultBackground,
  ),
  edgeGuard: numberSettingAtom("edgeGuard", validEdgeGuard),
  touchTolerance: numberSettingAtom("touchTolerance", validTouchTolerance),
  mouseTolerance: numberSettingAtom("mouseTolerance", validMouseTolerance),
  snapTolerance: numberSettingAtom("snapTolerance", validSnapTolerance),
  angleTolerance: numberSettingAtom("angleTolerance", validAngleTolerance),
  rotationGesture: settingAtom(
    "rotationGesture",
    validRotationGesture,
    validRotationGesture,
  ),
  overlapEffect: settingAtom(
    "overlapEffect",
    validOverlapEffect,
    validOverlapEffect,
  ),
  pocketEnabled: settingAtom("pocketEnabled", (raw) => raw !== "false"),
  pocketMode: settingAtom("pocketMode", validPocketMode),
  legacyPocketWidth: numberSettingAtom("pocketWidth", validPocketWidth),
  pocketColumns: numberSettingAtom(
    "pocketColumns",
    (value) =>
      typeof value === "number" && Number.isFinite(value)
        ? Math.max(1, Math.min(20, Math.round(value)))
        : 0,
    false,
  ),
  // The new adjustment has a different neutral value. Read legacy sizes
  // without rewriting them until the user actually changes the setting.
  pocketSize: settingAtom(
    "pocketSizeAdjustment",
    (raw) => {
      if (raw !== null) return validPocketSize(Number(raw));
      try {
        const legacy = localStorage.getItem("pocketSize");
        return legacy === null
          ? defaultPocketSize
          : validPocketSize(Number(legacy) / pocketBaseScale);
      } catch {
        return defaultPocketSize;
      }
    },
    validPocketSize,
  ),
  pixelAlignDrag: settingAtom("pixelAlignDrag", (raw) => raw === "true"),
  renderQuality: numberSettingAtom("renderQuality", validRenderQuality),
  rasterQuality: numberSettingAtom("rasterQuality", validRasterQuality),
  rasterTarget: numberSettingAtom("rasterTarget", validRasterTarget),
  rasterBudget: numberSettingAtom("rasterBudget", validRasterBudget),
};

// Preserve legacy pocket width as a column count before changing thumbnail size.
export const changePocketSizeAtom = atom(
  null,
  (get, set, { value, sidePitch }: { value: number; sidePitch: number }) => {
    if (!get(settings.pocketColumns)) {
      const columns = Math.max(
        1,
        Math.floor(get(settings.legacyPocketWidth) / sidePitch),
      );
      set(settings.pocketColumns, columns);
    }
    set(settings.pocketSize, value);
  },
);
