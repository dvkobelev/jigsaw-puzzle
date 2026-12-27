import { useEffect, useRef, useState } from "react";
import { Workbox } from "workbox-window";

// Manual checks distinguish a downloaded update from an up-to-date app.
function waitForWorker(worker: ServiceWorker) {
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      worker.removeEventListener("statechange", changed);
      if (error) reject(error);
      else resolve();
    };
    const changed = () => {
      if (worker.state === "redundant")
        finish(new Error("Installation failed"));
      else if (worker.state !== "installing") finish();
    };
    const timer = setTimeout(() => finish(new Error("Update timeout")), 15000);
    worker.addEventListener("statechange", changed);
    changed();
  });
}

// One-shot, tab-local handoff; ordinary reloads still open the library.
const updatePartyKey = "jigsaw-update-party";
export function rememberUpdateParty(id?: string) {
  try {
    if (id) sessionStorage.setItem(updatePartyKey, id);
    else sessionStorage.removeItem(updatePartyKey);
  } catch {
    // The party remains safely stored in IndexedDB if sessionStorage is blocked.
  }
}
export function takeUpdateParty() {
  try {
    const id = sessionStorage.getItem(updatePartyKey);
    sessionStorage.removeItem(updatePartyKey);
    return id;
  } catch {
    return null;
  }
}

export function useAppUpdate() {
  const supported = import.meta.env.PROD && "serviceWorker" in navigator;
  const registration = useRef<Promise<
    ServiceWorkerRegistration | undefined
  > | null>(null);
  const workbox = useRef<Workbox | null>(null);
  const changedController = useRef(false);
  const pendingCheck = useRef<Promise<void> | null>(null);
  const applyingRef = useRef(false);
  const beforeReload = useRef<(() => void) | undefined>(undefined);
  const activationTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");

  function check(manual = true) {
    if (!supported) {
      if (manual) setMessage("Обновления доступны в опубликованной версии.");
      return Promise.resolve();
    }
    if (manual) {
      setChecking(true);
      setMessage("");
    }
    if (pendingCheck.current) return pendingCheck.current;
    pendingCheck.current = (async () => {
      try {
        const reg = await registration.current;
        if (!reg) throw new Error("No registration");
        if (!reg.waiting && !changedController.current) {
          await reg.update();
          if (reg.installing) await waitForWorker(reg.installing);
        }
        const ready =
          Boolean(reg.waiting && navigator.serviceWorker.controller) ||
          changedController.current;
        setAvailable(ready);
        setMessage(ready ? "" : "Установлена актуальная версия.");
      } catch {
        setMessage(
          "Не удалось проверить обновления. Проверьте подключение к интернету.",
        );
      } finally {
        setChecking(false);
        pendingCheck.current = null;
      }
    })();
    return pendingCheck.current;
  }

  useEffect(() => {
    if (!supported) return;
    let previous = navigator.serviceWorker.controller;
    const controllerChanged = () => {
      const current = navigator.serviceWorker.controller;
      if (previous && current && previous !== current) {
        changedController.current = true;
        setAvailable(true);
        setMessage("");
        if (applyingRef.current) {
          clearTimeout(activationTimeout.current);
          beforeReload.current?.();
          location.reload();
        }
      }
      previous = current;
    };
    let last = Date.now();
    const onReturn = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - last >= 30000
      ) {
        last = Date.now();
        void check(false);
      }
    };
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      controllerChanged,
      options,
    );
    document.addEventListener("visibilitychange", onReturn, options);
    window.addEventListener("focus", onReturn, options);
    window.addEventListener("online", onReturn, options);
    // Workbox handles waiting workers but leaves reloading to the game.
    // Keep imported worker scripts out of the HTTP cache during updates.
    const base = import.meta.env.BASE_URL;
    const wb = new Workbox(base + "sw.js", {
      scope: base,
      updateViaCache: "none",
    });
    workbox.current = wb;
    const waiting = () => {
      if (navigator.serviceWorker.controller) {
        setAvailable(true);
        setMessage("");
      }
    };
    wb.addEventListener("waiting", waiting);
    registration.current = wb.register({ immediate: true });
    void registration.current.then(
      () => check(false),
      () => setMessage("Не удалось подключить службу обновлений."),
    );
    const interval = setInterval(onReturn, 15 * 60 * 1000);
    return () => {
      clearInterval(interval);
      clearTimeout(activationTimeout.current);
      listeners.abort();
      wb.removeEventListener("waiting", waiting);
    };
  }, [supported]);

  function failedActivation() {
    clearTimeout(activationTimeout.current);
    applyingRef.current = false;
    beforeReload.current = undefined;
    setApplying(false);
    setMessage("Не удалось установить обновление. Попробуйте ещё раз.");
  }

  async function apply(onReload: () => void) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    beforeReload.current = onReload;
    setApplying(true);
    setMessage("");
    try {
      const reg = await registration.current;
      if (changedController.current) {
        beforeReload.current?.();
        location.reload();
        return;
      }
      if (!reg?.waiting) throw new Error("No waiting worker");
      activationTimeout.current = setTimeout(failedActivation, 15000);
      workbox.current?.messageSkipWaiting();
    } catch {
      failedActivation();
    }
  }

  return { available, checking, applying, message, check, apply };
}
