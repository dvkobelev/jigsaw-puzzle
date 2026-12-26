import { useEffect, useRef, useState } from "react";

function waitForWorker(worker: ServiceWorker, timeout = 15000) {
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      worker.removeEventListener("statechange", changed);
    };
    const changed = () => {
      if (
        ["installed", "activating", "activated", "redundant"].includes(
          worker.state,
        )
      ) {
        finish();
        if (worker.state === "redundant")
          reject(new Error("Installation failed"));
        else resolve();
      }
    };
    const timer = setTimeout(() => {
      finish();
      reject(new Error("Update timeout"));
    }, timeout);
    worker.addEventListener("statechange", changed);
    changed();
  });
}

export function useAppUpdate() {
  const registration = useRef<Promise<ServiceWorkerRegistration> | null>(null);
  const changedController = useRef(false);
  const pendingCheck = useRef<Promise<void> | null>(null);
  const applyingRef = useRef(false);
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");
  const supported = import.meta.env.PROD && "serviceWorker" in navigator;

  function check(manual = true) {
    if (!supported) {
      if (manual) setMessage("Обновления доступны в опубликованной версии.");
      return Promise.resolve();
    }
    if (pendingCheck.current) {
      if (manual) setChecking(true);
      return pendingCheck.current;
    }
    if (manual) {
      setChecking(true);
      setMessage("");
    }
    const task = (async () => {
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
    pendingCheck.current = task;
    return task;
  }

  useEffect(() => {
    if (!supported) return;
    let previous = navigator.serviceWorker.controller;
    const controllerChanged = () => {
      const current = navigator.serviceWorker.controller;
      if (previous && current && current !== previous) {
        changedController.current = true;
        setAvailable(true);
      }
      previous = current;
    };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      controllerChanged,
    );
    const base = import.meta.env.BASE_URL;
    registration.current = navigator.serviceWorker.register(base + "sw.js", {
      scope: base,
      updateViaCache: "none",
    });
    let disposed = false;
    let cleanup = () => {};
    registration.current.then(
      (reg) => {
        if (disposed) return;
        const inspect = () => {
          if (reg.waiting && navigator.serviceWorker.controller)
            setAvailable(true);
        };
        const found = () => {
          const worker = reg.installing;
          if (worker) void waitForWorker(worker).then(inspect, () => {});
        };
        reg.addEventListener("updatefound", found);
        cleanup = () => reg.removeEventListener("updatefound", found);
        inspect();
        found();
        void check(false);
      },
      () => setMessage("Не удалось подключить службу обновлений."),
    );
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
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    const interval = setInterval(onReturn, 15 * 60 * 1000);
    return () => {
      disposed = true;
      cleanup();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        controllerChanged,
      );
    };
  }, [supported]);

  async function apply() {
    if (applyingRef.current) return;
    applyingRef.current = true;
    setApplying(true);
    setMessage("");
    try {
      const reg = await registration.current;
      if (!reg) throw new Error("No registration");
      if (!changedController.current) {
        const waiting = reg.waiting;
        if (!waiting) throw new Error("No waiting worker");
        await new Promise<void>((resolve, reject) => {
          const finish = () => {
            clearTimeout(timer);
            navigator.serviceWorker.removeEventListener(
              "controllerchange",
              changed,
            );
          };
          const changed = () => {
            finish();
            resolve();
          };
          const timer = setTimeout(() => {
            finish();
            reject(new Error("Activation timeout"));
          }, 15000);
          navigator.serviceWorker.addEventListener("controllerchange", changed);
          waiting.postMessage({ type: "SKIP_WAITING" });
        });
      }
      location.reload();
    } catch {
      setMessage("Не удалось установить обновление. Попробуйте ещё раз.");
      setApplying(false);
      applyingRef.current = false;
    }
  }
  return { available, checking, applying, message, check, apply };
}
