const CACHE_NAME = "biology-proj-v16-panel-layout";
const APP_FILES = [
  "./",
  "./index.html",
  "./code/main/index.html",
  "./code/main/style.css",
  "./code/main/script.js",
  "./code/config/supabase-config.js",
  "./code/features/field-station/field-station.css",
  "./code/features/field-station/field-station.js",
  "./code/features/ecology-suite/ecology-suite.css",
  "./code/features/ecology-suite/ecology-suite.js",
  "./code/features/forest-climate/forest-climate.js",
  "./code/features/three-d-mode/three-d-mode.js",
  "./code/features/panel-layout/panel-layout.js",





  "./code/observatory/observatory.css",
  "./code/observatory/observatory.js",
  "./images/favicon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;

        if (request.mode === "navigate") {
          return caches.match("./code/main/index.html");
        }

        return Response.error();
      })
  );
});
