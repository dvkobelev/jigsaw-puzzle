import type { Atom } from "jotai/vanilla";
import type { createStore } from "jotai/vanilla";
import type { game } from "../../engine/game";
import { settings } from "./settings";

type Store = ReturnType<typeof createStore>;
type Game = ReturnType<typeof game>;

// The engine is independent of Jotai. Only this adapter knows about both.
// Initial options are read synchronously; subscriptions only apply changes.
export function readGameSettings(store: Store) {
  return {
    background: store.get(settings.background),
    pocketEnabled: store.get(settings.pocketEnabled),
    pocketSize: store.get(settings.pocketSize),
    renderQuality: store.get(settings.renderQuality),
    pixelAlignDrag: store.get(settings.pixelAlignDrag),
    rasterQuality: store.get(settings.rasterQuality),
    rasterTarget: store.get(settings.rasterTarget),
    rasterBudget: store.get(settings.rasterBudget),
    touchTolerance: store.get(settings.touchTolerance),
    mouseTolerance: store.get(settings.mouseTolerance),
    snapTolerance: store.get(settings.snapTolerance),
    angleTolerance: store.get(settings.angleTolerance),
    rotationGesture: store.get(settings.rotationGesture),
    overlapEffect: store.get(settings.overlapEffect),
  };
}

export function bindGameSettings(
  store: Store,
  instance: Pick<
    Game,
    | "setBackground"
    | "setPocketEnabled"
    | "setPocketSize"
    | "setRenderQuality"
    | "setPixelAlignDrag"
    | "setRasterQuality"
    | "setRasterTarget"
    | "setRasterBudget"
    | "setTouchTolerance"
    | "setMouseTolerance"
    | "setSnapTolerance"
    | "setAngleTolerance"
    | "setRotationGesture"
    | "setOverlapEffect"
  >,
  initial = readGameSettings(store),
) {
  const cleanups: (() => void)[] = [];
  function watch<T>(setting: Atom<T>, previous: T, apply: (value: T) => void) {
    const sync = () => {
      const value = store.get(setting);
      if (Object.is(previous, value)) return;
      previous = value;
      apply(value);
    };
    cleanups.push(store.sub(setting, sync));
    // Mounting a storage atom may synchronously refresh its value.
    sync();
  }
  watch(settings.background, initial.background, instance.setBackground);
  watch(
    settings.pocketEnabled,
    initial.pocketEnabled,
    instance.setPocketEnabled,
  );
  watch(settings.pocketSize, initial.pocketSize, instance.setPocketSize);
  watch(
    settings.pixelAlignDrag,
    initial.pixelAlignDrag,
    instance.setPixelAlignDrag,
  );
  watch(
    settings.renderQuality,
    initial.renderQuality,
    instance.setRenderQuality,
  );
  watch(
    settings.rasterQuality,
    initial.rasterQuality,
    instance.setRasterQuality,
  );
  watch(settings.rasterTarget, initial.rasterTarget, instance.setRasterTarget);
  watch(settings.rasterBudget, initial.rasterBudget, instance.setRasterBudget);
  watch(
    settings.touchTolerance,
    initial.touchTolerance,
    instance.setTouchTolerance,
  );
  watch(
    settings.mouseTolerance,
    initial.mouseTolerance,
    instance.setMouseTolerance,
  );
  watch(
    settings.snapTolerance,
    initial.snapTolerance,
    instance.setSnapTolerance,
  );
  watch(
    settings.angleTolerance,
    initial.angleTolerance,
    instance.setAngleTolerance,
  );
  watch(
    settings.rotationGesture,
    initial.rotationGesture,
    instance.setRotationGesture,
  );
  watch(
    settings.overlapEffect,
    initial.overlapEffect,
    instance.setOverlapEffect,
  );
  return () => cleanups.forEach((unsubscribe) => unsubscribe());
}
