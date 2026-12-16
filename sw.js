/* Free Bengal Chronicle: Offline-First Service Worker (v3.2.2) */
const CACHE_NAME = "fbc-v3.2.2-20261216";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./reference.html",
  "./sources.html",
  "./themes.html",
  "./atlas.html",
  "./people.html",
  "./glossary.html",
  "./timeline.html",
  "./inquiries.html",
  "./assets/inquiries-ui.js",
  "./data/inquiries.js",
  "./data/inquiries-en.js",
  "./syllabus.html",
  "./progress.html",
  "./404.html",
  "./assets/favicon.svg",
  "./assets/styles.css",
  "./assets/app.js",
  "./assets/encyclopedia-ui.js",
  "./data/site.js",
  "./data/lessons.js",
  "./data/encyclopedia.js",
  "./maps/plate-07-1971-sectors.svg",
  "./maps/plate-08-post1971-milestones.svg",
  "./maps/plate-09-july2024-transition.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const isDocOrCode = /\.(html|js|css|json|webmanifest)(\?|$)/i.test(url.pathname + url.search) || url.pathname.endsWith("/");
  if (isDocOrCode) {
    // Network-first so users always see the latest deployed UI/content when online
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match("./index.html")))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const net = fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
