// Deal Breaker service worker: makes the app installable and opens it without a connection.
// The app page is network-first, so a new version reaches the phone as soon as it's online; the icons and
// the logo come from the cache. Google, Drive and the AI service are never cached: they go straight out.
const CACHE = "deal-breaker-__VERSION__";
const SHELL = ["./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-192.png", "./icon-maskable-512.png", "./kappa-logo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("deal-breaker-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // only this site's own files; everything else (Google, Drive, maps, AI) is left to the network
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // the app page: the latest when online, the last one seen when not
    e.respondWith(
      fetch(req)
        .then((res) => {
          // only the app page itself is kept for offline use (not the signing page, not the sign-in return page)
          if (res.ok && !/\/(sign|oauth)\.html$/.test(url.pathname)) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("./", copy));
          }
          return res;
        })
        .catch(() => caches.match(/\/(sign|oauth)\.html$/.test(url.pathname) ? req : "./").then((r) => r || caches.match(req))),
    );
    return;
  }
  if (/\.(png|svg|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});
