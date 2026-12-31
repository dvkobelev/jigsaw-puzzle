import type { CollectionId } from "../../library/images/collections";
import type { LibraryTab } from "../../ui/library/library-navigation";
import type { GameModal } from "../../ui/dialogs/game-dialogs";

type Detail = { kind: "setup" | "game"; id: string };
type RouteDialog =
  | { kind: NonNullable<GameModal> }
  | { kind: "delete"; type: "image" | "party"; id: string };

export type AppRoute = {
  tab: LibraryTab;
  collection?: CollectionId;
  detail?: Detail;
  dialog?: RouteDialog;
};

const key = "__jigsawNavigation";
const legacyKey = "__jigsawSettings";
export const rootRoute: AppRoute = { tab: "gallery" };

// Only hierarchy, not every tab change or every game action, is history.
export function routeStack(route: AppRoute): AppRoute[] {
  const stack: AppRoute[] = [rootRoute];
  let page = rootRoute;
  if (route.collection) {
    page = { ...page, collection: route.collection };
    stack.push(page);
  }
  if (route.tab === "parties") {
    page = { ...page, tab: "parties" };
    stack.push(page);
  }
  if (route.detail) {
    page = { ...page, detail: route.detail };
    stack.push(page);
  }
  if (route.dialog) stack.push({ ...page, dialog: route.dialog });
  return stack;
}

export function readRoute(state: unknown): AppRoute {
  if (!state || typeof state !== "object") return rootRoute;
  const record = state as Record<string, unknown>;
  const route = record[key] as AppRoute | undefined;
  if (route?.tab === "gallery" || route?.tab === "parties") return route;
  // Settings-only history entries from v0.39.5/6.
  if (record[legacyKey] === true)
    return { ...rootRoute, dialog: { kind: "settings" } };
  return rootRoute;
}

type NavigationHistory = Pick<
  History,
  "state" | "pushState" | "replaceState" | "go"
>;
const sameRoute = (a: AppRoute, b: AppRoute) =>
  a.tab === b.tab &&
  a.collection === b.collection &&
  a.detail?.kind === b.detail?.kind &&
  a.detail?.id === b.detail?.id &&
  JSON.stringify(a.dialog) === JSON.stringify(b.dialog);

// Browser history is a projection of the visible screen hierarchy. The UI
// never needs to hold image data, engine objects or callbacks in history.state.
export function navigationHistory(
  history: NavigationHistory,
  onPop: (route: AppRoute) => void,
) {
  let pending: AppRoute | undefined;
  function write(route: AppRoute, push = false) {
    const state = history.state;
    const record = state && typeof state === "object" ? { ...state } : {};
    delete record[legacyKey];
    record[key] = route;
    if (push) history.pushState(record, "");
    else history.replaceState(record, "");
  }
  function sync(route: AppRoute) {
    if (pending) {
      // A quick second UI action may arrive before the first history.go.
      pending = route;
      return;
    }
    const current = readRoute(history.state);
    const stack = routeStack(route);
    const depth = routeStack(current).length - 1;
    const target = stack.length - 1;
    try {
      if (target < depth) {
        pending = route;
        history.go(target - depth);
        return;
      }
      if (!sameRoute(current, stack[depth]) || !history.state?.[key])
        write(stack[depth]);
      for (let i = depth + 1; i <= target; i++) write(stack[i], true);
    } catch {
      // Navigation buttons still work where history access is restricted.
      pending = undefined;
    }
  }
  return {
    sync,
    pop(state: unknown) {
      if (pending) {
        const route = pending;
        pending = undefined;
        // The UI already moved. Do not reopen an intermediate screen.
        sync(route);
      } else onPop(readRoute(state));
    },
  };
}
