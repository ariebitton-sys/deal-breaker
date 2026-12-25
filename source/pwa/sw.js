// Deal Breaker service worker: makes the app installable and opens it without a connection.
// The app page is network-first, so a new version reaches the phone as soon as it's online; the icons and
// the logo come from the cache. Google, Drive and the AI service are never cached: they go straight out.
const CACHE = "deal-breaker-__VERSION__";
// v157: and what the page is built with (lib/), so it really opens offline: they came from an outside site
const SHELL = ["./", "./lib/react-18.3.1.min.js", "./lib/react-dom-18.3.1.min.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-192.png", "./icon-maskable-512.png", "./kappa-logo.png"];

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

// v113: videos from the project's Drive photos folder play in the app. A <video> can't send the Google sign-in, and
// Drive no longer takes it in the address, so the app points the video at ./__dv/<file id> and this worker fetches
// the part the player asks for (Range) from Drive with the sign-in, and hands it back: the video streams and seeks
// without being downloaded whole. The app gives the worker its sign-in with each video (and when asked).
let dvTok = "";
self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type === "dv-ping") {
    if (d.token) dvTok = d.token;
    if (e.ports && e.ports[0]) e.ports[0].postMessage({ dv: 1 });
  }
});
// ask the page for the sign-in (fresh: renewed, after Drive said it expired)
const dvAsk = async (e, fresh) => {
  const one = e.clientId ? await self.clients.get(e.clientId) : null;
  const list = one ? [one] : await self.clients.matchAll({ type: "window" });
  for (const c of list) {
    const tok = await new Promise((res) => {
      const ch = new MessageChannel();
      const t = setTimeout(() => res(""), fresh ? 15000 : 4000);
      ch.port1.onmessage = (m) => (clearTimeout(t), res((m.data && m.data.token) || ""));
      c.postMessage({ type: "dv-token", fresh: !!fresh }, [ch.port2]);
    });
    if (tok) return (dvTok = tok);
  }
  return "";
};
const dvProxy = async (e, url) => {
  const id = decodeURIComponent(url.pathname.split("/__dv/")[1] || "");
  const size = +url.searchParams.get("s") || 0;
  const mime = url.searchParams.get("m") || "video/mp4";
  const range = e.request.headers.get("range") || "";
  let start = 0,
    end = size ? size - 1 : -1;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  if (m && size) {
    if (m[1] === "" && m[2] !== "") start = Math.max(0, size - +m[2]);
    else {
      start = +m[1] || 0;
      if (m[2] !== "") end = Math.min(+m[2], size - 1);
    }
    if (start >= size) return new Response("", { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const get = (tok) =>
    fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
      headers: { Authorization: "Bearer " + tok, ...(m && size ? { Range: `bytes=${start}-${end}` } : {}) },
    });
  let tok = dvTok || (await dvAsk(e, false));
  if (!tok) return new Response("", { status: 401 });
  let up = await get(tok);
  if (up.status === 401) {
    tok = await dvAsk(e, true);
    if (!tok) return new Response("", { status: 401 });
    up = await get(tok);
  }
  if (!up.ok) return new Response("", { status: up.status });
  const h = { "Content-Type": mime, "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (!size) return new Response(up.body, { status: 200, headers: h });
  if (m) return new Response(up.body, { status: 206, headers: { ...h, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  return new Response(up.body, { status: 200, headers: { ...h, "Content-Length": String(size) } });
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // only this site's own files; everything else (Google, Drive, maps, AI) is left to the network
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/__dv/")) {
    e.respondWith(dvProxy(e, url).catch(() => new Response("", { status: 502 })));
    return;
  }
  if (req.mode === "navigate") {
    // the app page: the latest when online, the last one seen when not
    e.respondWith(
      fetch(req)
        .then((res) => {
          // only the app page itself is kept for offline use (not the signing page, the sign-in return page or an investor brief)
          if (res.ok && !/\/(sign|oauth|brief)\.html$/.test(url.pathname)) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("./", copy));
          }
          return res;
        })
        .catch(() => caches.match(/\/(sign|oauth|brief)\.html$/.test(url.pathname) ? req : "./").then((r) => r || caches.match(req))),
    );
    return;
  }
  // a library's file never changes (its version is in its name): kept the first time it's used
  if (/\/lib\//.test(url.pathname)) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(
        (r) =>
          r ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  if (/\.(png|svg|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});
