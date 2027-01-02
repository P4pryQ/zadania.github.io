/* Synchronizacja postępu między urządzeniami (bez kont – kod łączący)
   - POST /sync       {code, start:""|"nowy"|"dolacz", rev, now, items:[{k, t, v}]}
                      -> {rev, more, items:[{k, v}]}  (zmiany z innych urządzeń od wersji rev)
   - POST /sync/usun  {code} -> usuwa wszystkie dane tego kodu
   Klucze: "d:<id>" zrobione (v: 0|1), "r:<id>" ostatni wynik zadania, "h:<chwila>" arkusz z historii (null = usunięty),
   "p:<skrót listy zadań>" wydruk (null = usunięty), "s:<nazwa>" ustawienie, "g:<data>" dzień dziennego celu (mergeDay).
   Odpowiedź ma p:2 (1 = serwer zna wydruki, 2 = także ustawienia i dni) – strona wysyła tylko to, co serwer zna.
   Każdy kod ma własny Durable Object z SQLite. Konflikt: wygrywa nowsza zmiana (t) – osobno dla każdego klucza;
   przegrana wersja wraca do urządzenia zastąpiona aktualną. Wyjątek: dni celu są łączone, więc zadania z dwóch urządzeń się sumują. Dane nieużywane przez rok są kasowane (alarm). */

const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{16}$/;            // Crockford base32: 80 losowych bitów
const KEY_RE = /^(d:|r:)[\w.-]{1,120}$|^h:\d{10,16}$|^p:[0-9a-z]{4,16}$|^s:[A-Za-z]{1,20}$|^g:\d{4}-\d\d-\d\d$/;
const MAX_BODY = 1.5e6, MAX_ITEMS = 500, MAX_ITEM = 5e5, MAX_DB = 20e6;   // znaki / sztuki / znaki / bajty na kod
const PAGE_ITEMS = 500, PAGE_SIZE = 8e5;
const MAX_DAY_IDS = 3000;
const DAY = 864e5, KEEP = 365 * DAY, PER_MIN = 120;

export async function handleSync(req, env, path, ip, json, callLimiter, limiter) {
  if (req.method !== "POST" || (path !== "/sync" && path !== "/sync/usun")) return json({ error: "Nie ma takiego adresu." }, 404);
  if (+(req.headers.get("Content-Length") || 0) > MAX_BODY * 2) return json({ error: "Za dużo danych naraz." }, 413);
  let b;
  try { const s = await req.text(); if (s.length > MAX_BODY) return json({ error: "Za dużo danych naraz." }, 413); b = JSON.parse(s); } catch { return json({ error: "Niepoprawne dane." }, 400); }
  if (!b || !CODE_RE.test(b.code)) return json({ error: "Niepoprawny kod.", kod: true }, 400);
  const start = b.start === "nowy" || b.start === "dolacz" ? b.start : "";
  if (path === "/sync" && start) {                    // zakładanie i dołączanie: limit na adres IP
    const n = (v, d) => { const x = parseInt(v); return isFinite(x) && x >= 0 ? x : d; };
    const l = await callLimiter(limiter, { op: "sync", ip, nowy: start === "nowy", env: { ip: n(env.LIMIT_SYNC_IP, 60), nowe: n(env.LIMIT_SYNC_NEW, 500) } });
    if (!l.ok) return json({ error: "Za dużo prób połączenia dzisiaj. Spróbuj jutro." }, 429);
  }
  const msg = path === "/sync/usun" ? { op: "usun" }
    : { op: "sync", start, rev: b.rev, now: b.now, items: Array.isArray(b.items) ? b.items.slice(0, MAX_ITEMS) : [] };
  const r = await env.SYNC.get(env.SYNC.idFromName(b.code)).fetch("https://sync/", { method: "POST", body: JSON.stringify(msg) });
  return json(await r.json(), r.status);
}

const int = (v, max) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
/* wartość do zapisania (tekst JSON) albo undefined, gdy niepoprawna */
function cleanValue(k, v) {
  if (k[0] === "d") return v ? "1" : "0";
  if (k[0] === "r") {
    if (!v || typeof v !== "object") return undefined;
    const o = { n: int(v.n, 1e6), ok: v.ok ? 1 : 0, t: int(v.t, 1e14) };
    if (v.skip) o.skip = 1;
    if (v.u) o.u = int(v.u, 1e14);
    return JSON.stringify(o);
  }
  if (k[0] === "s") return typeof v === "boolean" || Number.isFinite(v) || typeof v === "string" && v.length <= 40 ? JSON.stringify(v) : undefined;
  if (k[0] === "g") {
    if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
    const ids = Object.entries(v.ids && typeof v.ids === "object" ? v.ids : {}).filter(([id, x]) => /^[\w.-]{1,120}$/.test(id) && int(x, 1e6) > 0).slice(0, MAX_DAY_IDS);
    return dayJSON({ n: int(v.n, 1e5), g: int(v.g, 1e4), c: int(v.c, 1e6), ids: ids.map(([id, x]) => [id, int(x, 1e6)]) });
  }
  if (v === null) return "null";
  if (k[0] === "p") {
    if (typeof v !== "object" || !Array.isArray(v.ids)) return undefined;
    const str = (x, n) => typeof x === "string" ? x.slice(0, n) : "";
    const ids = v.ids.filter(x => typeof x === "string" && /^[\w.-]{1,120}$/.test(x));
    if (!ids.length || ids.length !== v.ids.length || ids.length > 2000) return undefined;
    return JSON.stringify({ nr: int(v.nr, 1e6), name: str(v.name, 120), own: str(v.own, 60), k: str(v.k, 120), level: str(v.level, 20), grid: !!v.grid, card: !!v.card, t: int(v.t, 1e14), mt: int(v.mt, 1e14), ids });
  }
  if (typeof v !== "object" || Array.isArray(v) || "h:" + v.hid !== k || typeof v.k !== "string" || !Array.isArray(v.ids)) return undefined;
  const s = JSON.stringify(v);
  return s.length <= MAX_ITEM ? s : undefined;
}

/* DZIEŃ CELU {n, g, c, ids}: n – liczba zadań, gdy nie ma ich listy (starsze dni), g – cel, c – ile razy dzień wyczyszczono,
   ids {zadanie: stan}: 1 rozwiązane, 2, 4, 6… oznaczone „Zrobione”, 3, 5… oznaczenie cofnięte. Ten sam zapis co w src/app.js (sekcja „Dzienny cel”).
   Łączenie nie zależy od kolejności: wyższe c zastępuje dzień, przy równym sumują się zadania (1 wygrywa, inaczej większy stan). */
const dayJSON = o => JSON.stringify({ n: o.n, g: o.g, c: o.c, ids: Object.fromEntries(o.ids.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)) });
function mergeDay(oldS, newS, newer) {
  const a = JSON.parse(oldS), b = JSON.parse(newS);
  if (a.c !== b.c) return a.c > b.c ? oldS : newS;
  const ids = new Map(Object.entries(a.ids));
  for (const [id, x] of Object.entries(b.ids)) { const y = ids.get(id); if (y !== undefined || ids.size < MAX_DAY_IDS) ids.set(id, x === 1 || y === 1 ? 1 : Math.max(x, y || 0)); }
  const g = !a.g || !b.g ? a.g || b.g : newer > 0 ? b.g : newer < 0 ? a.g : Math.min(a.g, b.g);
  return dayJSON({ n: Math.max(a.n, b.n), g, c: a.c, ids: [...ids] });
}

export class Sync {
  constructor(ctx) { this.ctx = ctx; this.sql = ctx.storage.sql; this.hits = []; }
  exists() { return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='meta'").toArray().length > 0; }

  async fetch(req) {
    const m = await req.json(), now = Date.now(), res = (o, status = 200) => Response.json(o, { status });
    this.hits = this.hits.filter(t => now - t < 60000);
    if (this.hits.length >= PER_MIN) return res({ error: "Za dużo zapytań. Spróbuj za minutę." }, 429);
    this.hits.push(now);

    if (m.op === "usun") { await this.wipe(); return res({ ok: true }); }
    if (!this.exists()) {
      if (m.start !== "nowy") return res({ error: "Nie ma takiego kodu.", brak: true }, 404);
      this.ctx.storage.transactionSync(() => {
        this.sql.exec("CREATE TABLE items (k TEXT PRIMARY KEY, t INTEGER NOT NULL, rev INTEGER NOT NULL, v TEXT NOT NULL) WITHOUT ROWID");
        this.sql.exec("CREATE INDEX items_rev ON items (rev)");
        this.sql.exec("CREATE TABLE meta (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, seen INTEGER NOT NULL)");
        this.sql.exec("INSERT INTO meta VALUES (1, 0, 0)");
      });
    }
    const meta = this.sql.exec("SELECT rev, seen FROM meta WHERE id = 1").one();
    if (now - meta.seen > 7 * DAY) {                  // odświeżenie terminu kasowania – najwyżej raz na tydzień
      this.sql.exec("UPDATE meta SET seen = ? WHERE id = 1", now);
      await this.ctx.storage.setAlarm(now + KEEP);
    }
    if (m.items.length && this.sql.databaseSize > MAX_DB) return res({ error: "Limit miejsca dla tego kodu jest wykorzystany." }, 413);
    return res(this.ctx.storage.transactionSync(() => this.merge(m, meta.rev, now)));
  }

  merge(m, rev0, now) {
    // zegar urządzenia może się spieszyć lub spóźniać: czasy zmian przeliczane na czas serwera, nigdy w przyszłość
    let diff = Number.isFinite(m.now) ? now - m.now : 0;
    if (Math.abs(diff) < 60000) diff = 0;
    const own = new Set(), lost = [];
    let rev = rev0;
    for (const it of m.items) {
      if (!it || typeof it.k !== "string" || !KEY_RE.test(it.k)) continue;
      const v = cleanValue(it.k, it.v);
      if (v === undefined) continue;
      const t = Math.max(1, Math.min(now, Math.floor(Number.isFinite(it.t) ? it.t + diff : 1)));
      const old = this.sql.exec("SELECT t, v FROM items WHERE k = ?", it.k).toArray()[0];
      if (old && it.k[0] === "g") {                   // dzień celu: suma z obu urządzeń wraca też do wysyłającego
        const sum = mergeDay(old.v, v, t - old.t);
        if (sum !== v) lost.push({ k: it.k, v: JSON.parse(sum) });
        own.add(it.k);
        if (sum !== old.v) this.sql.exec("UPDATE items SET t = ?, rev = ?, v = ? WHERE k = ?", Math.max(t, old.t), ++rev, sum, it.k);
        else if (t > old.t) this.sql.exec("UPDATE items SET t = ? WHERE k = ?", t, it.k);
        continue;
      }
      if (old && old.v === v) { if (t > old.t) this.sql.exec("UPDATE items SET t = ? WHERE k = ?", t, it.k); own.add(it.k); continue; }
      if (old && old.t >= t) { lost.push({ k: it.k, v: JSON.parse(old.v) }); own.add(it.k); continue; }
      this.sql.exec("INSERT INTO items (k, t, rev, v) VALUES (?, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET t = excluded.t, rev = excluded.rev, v = excluded.v", it.k, t, ++rev, v);
      own.add(it.k);
    }
    if (rev !== rev0) this.sql.exec("UPDATE meta SET rev = ? WHERE id = 1", rev);

    // rev większe niż na serwerze = dane kodu założono od nowa -> wyślij całość
    const since = Number.isFinite(m.rev) && m.rev >= 0 && m.rev <= rev0 ? m.rev : 0;
    const out = lost;
    let last = since, n = 0, size = 0, more = false;
    if (since < rev) for (const r of this.sql.exec("SELECT k, rev, v FROM items WHERE rev > ? ORDER BY rev LIMIT ?", since, PAGE_ITEMS + 1)) {
      if (n >= PAGE_ITEMS || (n && size + r.v.length > PAGE_SIZE)) { more = true; break; }
      last = r.rev; n++;
      if (own.has(r.k)) continue;                     // urządzenie samo to właśnie wysłało (albo dostaje w „lost”)
      size += r.v.length; out.push({ k: r.k, v: JSON.parse(r.v) });
    }
    return { rev: more ? last : rev, more, items: out, p: 2 };
  }

  async wipe() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async alarm() { await this.wipe(); }
}
