// Keeps a copy of the app on the device so it opens without a connection.
// Online, the page itself is always fetched fresh, so edits to index.html show up
// on the next launch. If you change an icon or the font, raise the version number.
const CACHE = "shred-v3";
const FILES = ["./", "manifest.webmanifest", "archivo.woff2",
  "icons/shred-180.png", "icons/shred-192.png", "icons/shred-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // Other apps on this site share the same storage, so only remove this app's old
  // copies and those of Intervals, which used to live in this folder.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks
      .filter((k) => (k.startsWith("shred-") && k !== CACHE) || k.startsWith("intervals-"))
      .map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  const home = new URL(self.registration.scope).pathname;
  const path = new URL(request.url).pathname;

  if (request.mode === "navigate") {
    if (path !== home && path !== home + "index.html") return;
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const fresh = fetch(request.url, { cache: "no-cache" }).then(async (r) => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        await cache.put("./", r.clone());
        return r;
      });
      e.waitUntil(fresh.catch(() => {}));
      // On a weak connection, open the saved copy after 3 seconds
      const slow = new Promise((_, no) => setTimeout(() => no(new Error("slow")), 3000));
      try { return await Promise.race([fresh, slow]); }
      catch { return (await cache.match("./")) || fresh; }
    })());
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(request)) || fetch(request)));
});
