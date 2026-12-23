/* sw.js – service worker aplikacji (PWA). PLIK GENEROWANY z src/sw.js przez build_site.py – nie edytuj sw.js ręcznie.
   Oszczędnie dla baterii i internetu:
   - strona startuje z pamięci telefonu (nie pobiera 1,4 MB przy każdym otwarciu),
   - nowa wersja = nowy sw.js (build_site.py zmienia VERSION): przeglądarka sama go sprawdza (kilkanaście kB),
     a przy instalacji pobierana jest tylko strona i pliki, których jeszcze nie ma w telefonie –
     rysunki (nazwa = skrót treści), karta wzorów i MathJax są kopiowane ze starej wersji, bez pobierania,
   - postęp ucznia (localStorage) nie jest tu ruszany – zostaje przy aktualizacjach. */
const VERSION = "{{VERSION}}";
const CACHE = "matura-" + VERSION;
const PRECACHE = {{PRECACHE}};
const ALWAYS_FETCH = new Set(["./", "manifest.webmanifest"]);   // zmieniają się bez zmiany nazwy

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async u => {
      try {
        if (!ALWAYS_FETCH.has(u)) {
          const old = await caches.match(u);                    // jest już w telefonie (poprzednia wersja)
          if (old) { await c.put(u, old); return; }
        }
        await c.add(new Request(u, {cache: "no-cache"}));       // no-cache: rewalidacja (304), nie pełne pobranie
      } catch (err) {}                                          // brak jednego pliku nie psuje instalacji
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("matura-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;                             // zgłoszenia (POST) idą prosto do sieci
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && url.hostname !== "cdn.jsdelivr.net") return;

  // tylko sama strona – inne pliki otwierane w nowej karcie (np. karta wzorów PDF) idą niżej, pod własnym adresem
  if (same && /\/(index\.html)?$/.test(url.pathname)) {
    // najpierw pamięć telefonu; sieć tylko, gdy strony jeszcze nie ma (pierwsze otwarcie)
    e.respondWith(caches.open(CACHE).then(c => c.match("./").then(hit => hit || fetch(req).then(r => {
      if (r.ok && !url.search) c.put("./", r.clone());
      return r;
    }))));
    return;
  }

  e.respondWith(caches.match(req, {ignoreSearch: same}).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === "opaque") { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  })));
});
