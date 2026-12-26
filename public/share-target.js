// Imported by the generated Workbox service worker. This handler accepts
// native Android share POSTs without contacting the hosting server.
const shareEndpoint = new URL("share", self.registration.scope);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.href !== shareEndpoint.href)
    return;
  event.respondWith(receiveSharedImages(event.request));
});

async function receiveSharedImages(request) {
  const destination = new URL(self.registration.scope);
  try {
    const data = await request.formData();
    const files = data
      .getAll("images")
      .filter((file) => file instanceof File && file.size > 0);
    if (!files.length) throw new Error("No images");
    const id = crypto.randomUUID();
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("keyval-store");
      req.onupgradeneeded = () => req.result.createObjectStore("keyval");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("keyval", "readwrite");
        tx.objectStore("keyval").put(files, "share-inbox:" + id);
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
    destination.searchParams.set("shared", id);
  } catch {
    destination.searchParams.set("share-error", "1");
  }
  return Response.redirect(destination.href, 303);
}
