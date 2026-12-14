// Bump RELEASE for every resource change. One active worker serves one complete release.
const RELEASE = "1.0.0-12";
const PREFIX = `family-health:${new URL(self.registration.scope).pathname}:`;
const CACHE = PREFIX + RELEASE;
const ASSETS = [
  "./",
  "./index.html",
  "./css/app.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./js/app.js",
  "./js/ui.js",
  "./js/db.js",
  "./js/dates.js",
  "./js/model.js",
  "./js/backup.js",
  "./js/monitoring.js",
  "./js/plans.js",
  "./js/trends.js",
  "./js/medication-guide.js",
  "./js/medication-guide-data.js",
  "./js/calendar-data.js",
  "./js/calendar.js",
  "./js/notebook-data.js",
  "./js/notebook.js",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        await cache.addAll(
          ASSETS.map(
            (path) =>
              new Request(new URL(path, self.registration.scope), {
                cache: "reload",
              }),
          ),
        );
      } catch (e) {
        await caches.delete(CACHE);
        throw e;
      }
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (event) => {
  if (event.data === "ACTIVATE") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    !url.href.startsWith(self.registration.scope) ||
    url.origin !== location.origin
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(event.request, { ignoreSearch: true });
      if (hit) return hit;
      if (event.request.mode === "navigate")
        return cache.match(new URL("./index.html", self.registration.scope));
      return fetch(event.request);
    })(),
  );
});
