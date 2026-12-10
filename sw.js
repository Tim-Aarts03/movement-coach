// Keeps the coach usable without a connection; online, the newest version always wins.
const CACHE = "loopcoach";
const FILES = ["./", "style.css", "app.js", "engine.js", "strava.js", "state.js", "strength.js", "exercises.js", "hyrox.js", "strength-view.js", "ui.js", "recovery.js", "recovery-view.js", "privacy-view.js", "opening.js", "counter.js", "i18n.js", "lang-en.js", "icon.svg"];

self.addEventListener("install", (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES))));
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || !event.request.url.startsWith(self.location.origin)) return;
  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((response) => {
        const copy = response.clone();
        if (response.ok) event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)));
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })),
  );
});
