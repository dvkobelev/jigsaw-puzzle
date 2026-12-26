// One-time migration from releases without a "new version available" UI.
// Later releases wait for explicit confirmation in the page.
const updateProtocolCache = "puzzle-update-protocol-v1";
const updateProtocolMarker = new URL(
  "update-protocol-marker",
  self.registration.scope,
).href;
self.addEventListener("install", (event) => {
  if (!self.registration.active) return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(updateProtocolCache);
        if (!(await cache.match(updateProtocolMarker)))
          await self.skipWaiting();
      } catch {
        /* Leave the worker waiting if cache storage is unavailable. */
      }
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(updateProtocolCache);
        await cache.put(updateProtocolMarker, new Response("1"));
      } catch {
        /* The application can still run offline. */
      }
    })(),
  );
});
