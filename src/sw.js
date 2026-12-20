/* sw.js – service worker aplikacji (PWA). PLIK GENEROWANY z src/sw.js przez build_site.py – nie edytuj sw.js ręcznie.
   - instalacja: zapisuje w telefonie stronę, rysunki, kartę wzorów i MathJax → aplikacja działa bez internetu,
   - index.html: najpierw sieć (nowe zadania), bez sieci – kopia z pamięci,
   - pozostałe pliki: najpierw pamięć (nazwy rysunków to skróty treści, więc się nie zmieniają),
   - postęp ucznia (localStorage) nie jest tu ruszany – zostaje przy aktualizacjach. */
const VERSION = "{{VERSION}}";
const CACHE = "matura-" + VERSION;
const PRECACHE = {{PRECACHE}};

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u =>
    c.add(new Request(u, {cache: "reload"})).catch(() => {})   // brak jednego pliku nie psuje instalacji
  ))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("matura-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;                         // zgłoszenia (POST) idą prosto do sieci
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && url.hostname !== "cdn.jsdelivr.net") return;

  if (req.mode === "navigate" || (same && /\/(index\.html)?$/.test(url.pathname))) {
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put("./", cp)); }
      return r;
    }).catch(() => caches.match("./").then(r => r || caches.match(req))));
    return;
  }

  e.respondWith(caches.match(req, {ignoreSearch: same}).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === "opaque") { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  })));
});
