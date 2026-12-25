/* Ocena AI zadań otwartych (Cloudflare Worker + Workers AI; nic nie wychodzi poza Cloudflare)
   - POST /ocen   {items:[{id, question, points, answer, solution, result, work, hitK, hitN}]}
                  -> {oceny:[{id, punkty, status, blad, wyjasnienie, dalej}], model}
                  każde zadanie to osobne zapytanie do modelu; ta sama treść w ciągu 15 min (np. telefon
                  zgubił zasięg) dostaje zapamiętaną ocenę bez zużywania limitu
   - GET  /limity -> {dostepna, reset} – czy zostało coś ze wspólnej dziennej puli
   - GET  /admin/statystyki?dni=30 -> zużycie puli dziś i w kolejnych dniach; wymaga „Authorization: Bearer <ADMIN_KEY>”
   - POST /sync, /sync/usun -> synchronizacja postępu między urządzeniami (sync.js)
   Limit jest wspólny dla wszystkich (LIMIT_NEURONS w wrangler.toml) i liczony w neuronach w Durable Object
   „Limiter”. Ocena AI nie zapisuje adresu IP ani identyfikatora urządzenia, a do logów nie trafia treść. */

import { Sync, handleSync } from "./sync.js";
import { MAX, cleanItem, modelInput, estCost, realCost, readResult } from "./ocena.js";
export { Sync };

const TIMEOUT = 70000;   // ms na jedną odpowiedź modelu (strona czeka 90 s; w godzinach szczytu model odpowiada nawet po 40 s)

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGINS.split(",").map(s => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin) || (origin === "null" && isLocal(req)); // plik otwarty lokalnie
    const cors = okOrigin ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {};
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...cors } });
    const url = new URL(req.url);

    if (req.method === "OPTIONS") return new Response(null, { status: okOrigin ? 204 : 403, headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400" } });
    if (!okOrigin) return json({ error: "Niedozwolone źródło zapytania." }, 403);

    const limiter = env.LIMITER.get(env.LIMITER.idFromName("global"));
    if (url.pathname === "/sync" || url.pathname.startsWith("/sync/")) return handleSync(req, env, url.pathname, req.headers.get("CF-Connecting-IP") || "local", json, callLimiter, limiter);

    if (url.pathname === "/limity" && req.method === "GET") {
      const st = await callLimiter(limiter, { op: "status", env: limitsOf(env) });
      return json(isLocal(req) ? st : { dostepna: st.dostepna, reset: st.reset });
    }

    if (url.pathname === "/admin/statystyki" && req.method === "GET") {
      if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16) return json({ error: "Hasło administratora nie jest ustawione na serwerze (sekret ADMIN_KEY, co najmniej 16 znaków)." }, 503);
      const ok = await sameKey((req.headers.get("Authorization") || "").replace(/^Bearer /, ""), encodeURIComponent(env.ADMIN_KEY));
      const st = await callLimiter(limiter, { op: "admin", ok, ip: req.headers.get("CF-Connecting-IP") || "local", dni: Math.max(1, Math.min(366, parseInt(url.searchParams.get("dni")) || 30)), env: limitsOf(env) });
      return st.blokada ? json({ error: "Za dużo błędnych prób. Spróbuj za 15 minut." }, 429) : ok ? json(st) : json({ error: "Niepoprawne hasło." }, 401);
    }

    if (url.pathname !== "/ocen" || req.method !== "POST") return json({ error: "Nie ma takiego adresu." }, 404);

    let body;
    try { body = await req.json(); } catch { return json({ error: "Niepoprawne dane." }, 400); }
    const items = Array.isArray(body && body.items) ? body.items.slice(0, MAX.items).map(cleanItem).filter(Boolean) : [];
    if (!items.length) return json({ error: "Niepoprawne dane." }, 400);

    // zadania ocenione przed chwilą (ta sama treść) – z pamięci
    const keys = await Promise.all(items.map(sha)), hits = await callLimiter(limiter, { op: "cached", keys });
    const todo = items.map((it, i) => i).filter(i => !hits[i]);
    let neurony = 0;
    if (todo.length) {
      const est = todo.map(i => estCost(env.MODEL, items[i]));
      const lim = await callLimiter(limiter, { op: "take", est: est.reduce((a, b) => a + b, 0), min: Math.min(...est), n: todo.length, env: limitsOf(env) });
      if (!lim.ok) return json({ error: lim.error, limit: !!lim.limit, reset: lim.reset, retryAfter: lim.retryAfter || null }, 429);
      const res = await Promise.all(todo.map((i, k) => grade(env, items[i], est[k])));
      const full = res.some(r => r.full);
      neurony = res.reduce((a, r) => a + r.used, 0);
      const end = await callLimiter(limiter, { op: "settle", est: est.reduce((a, b) => a + b, 0), used: neurony, full, env: limitsOf(env),
        oceny: res.filter(r => r.ocena).length, bledy: res.filter(r => !r.ocena).length,
        store: todo.map((i, k) => res[k].ocena && [keys[i], res[k].ocena]).filter(Boolean) });
      todo.forEach((i, k) => { hits[i] = res[k].ocena || null; });
      if (!hits.some(Boolean)) return full ? json({ error: MSG_LIMIT, limit: true, reset: end.reset }, 429)
        : json({ error: "Ocena AI jest chwilowo niedostępna. Spróbuj za chwilę." }, 502);
    }
    // część zadań mogła się nie udać – strona pokaże przy nich „Oceń z AI” jeszcze raz
    const out = { oceny: hits.map((o, i) => o && { ...o, id: items[i].id }).filter(Boolean), model: env.MODEL };
    if (isLocal(req)) out.neurony = neurony;
    return json(out);
  }
};

const MSG_LIMIT = "Dzisiejsza wspólna pula ocen AI jest wyczerpana. Ocena AI będzie znowu dostępna po odnowieniu puli.";
function isLocal(req) { const h = new URL(req.url).hostname; return h === "localhost" || h === "127.0.0.1"; }
function limitsOf(env) {
  const n = (v, d) => { const x = parseInt(v); return isFinite(x) && x >= 0 ? x : d; };
  return { neurony: n(env.LIMIT_NEURONS, 9500), perMin: n(env.LIMIT_PER_MINUTE, 200) };
}
/* porównanie haseł w stałym czasie (na skrótach, więc długość też nic nie zdradza) */
async function sameKey(a, b) {
  const h = s => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)), [x, y] = await Promise.all([h(a), h(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}
async function sha(it) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(it)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function callLimiter(stub, msg) {
  const r = await stub.fetch("https://limiter/", { method: "POST", body: JSON.stringify(msg) });
  return r.json();
}

/* jedno zadanie -> {ocena?, used, full?}; druga próba tylko po szybkim błędzie albo niepoprawnej odpowiedzi */
async function grade(env, it, est) {
  let used = 0;
  for (let proba = 0; proba < 2; proba++) {
    const t0 = Date.now(); let r, tm;
    try {
      r = await Promise.race([env.AI.run(env.MODEL, modelInput(env.MODEL, it)),
        new Promise((_, no) => { tm = setTimeout(() => no(new Error("timeout")), TIMEOUT); })]);
    } catch (e) {
      const m = String(e && e.message || e);
      console.error("Workers AI", env.MODEL, m.slice(0, 200));   // bez treści zadania i rozwiązania
      if (/\b4006\b|daily free allocation|10,?000 neurons/i.test(m)) return { used, full: true };   // pula konta wyczerpana
      if (m === "timeout") return { used: used + est };   // model mógł już policzyć – liczymy ostrożnie
      if (Date.now() - t0 > 10000) return { used };
      await new Promise(ok => setTimeout(ok, 1500)); continue;
    } finally { clearTimeout(tm); }
    const c = realCost(env.MODEL, r); used += c == null ? est : c;
    try { return { ocena: readResult(r, it), used }; }
    catch (e) { console.error("Workers AI", env.MODEL, "niepoprawna odpowiedź:", e instanceof SyntaxError ? "JSON" : e.message); }
  }
  return { used };
}

/* ---------------- limity: jeden Durable Object ze wspólnym licznikiem na dobę UTC ---------------- */
export class Limiter {
  constructor(ctx) { this.ctx = ctx; this.day = ""; this.c = null; this.minute = []; this.cache = new Map(); this.wait = 0; this.bad = new Map(); this.hSave = 0; }
  async load() {
    const day = new Date().toISOString().slice(0, 10);
    if (this.day !== day || !this.c) {
      this.c = (await this.ctx.storage.get("c:" + day)) || {};
      if (this.day && this.day !== day) await this.ctx.storage.delete("c:" + this.day); // stary dzień
      this.h = (await this.ctx.storage.get("h:" + day)) || { o: 0, b: 0, n: 0, l: 0 };
      this.day = day;
    }
  }
  async fetch(req) {
    const m = await req.json(), L = m.env, now = Date.now();
    if (m.op === "cached") {   // pamięć ocen na 15 min (najwyżej 300 wpisów)
      for (const [k, v] of this.cache) if (now - v.t > 15 * 60000) this.cache.delete(k);
      return Response.json(m.keys.map(k => { const v = this.cache.get(k); return v ? v.data : null; }));
    }
    await this.load();
    const c = this.c, g = k => c[k] || 0, save = () => this.ctx.storage.put("c:" + this.day, c);
    if (m.op === "sync") {   // zakładanie kodu synchronizacji / dołączanie urządzenia
      const k = "y:" + m.ip;
      if (g(k) >= L.ip || (m.nowy && g("yn") >= L.nowe)) return Response.json({ ok: false });
      c[k] = g(k) + 1; if (m.nowy) c.yn = g("yn") + 1;
      await save();
      return Response.json({ ok: true });
    }
    // c.n – neurony zużyte dziś, c.full – do kiedy czekać po odmowie Cloudflare (pula konta pusta; po 30 min próbujemy znowu,
    // bo licznik Cloudflare może odnowić się z opóźnieniem, a odmowa nic nie kosztuje), wait – rezerwacje w toku
    const reset = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1)).toISOString();
    const pusta = c.full > now, left = () => pusta ? 0 : L.neurony - g("n") - this.wait;
    if (m.op === "status") return Response.json({ dostepna: !pusta && L.neurony - g("n") >= 200, reset, zuzyte: Math.round(g("n")), limit: L.neurony });
    // statystyki dnia „h:RRRR-MM-DD” (zostają): o – oceny, b – nieudane, n – neurony, l – odmowy z powodu puli
    if (m.op === "admin") {   // hasło sprawdzone w fetch(); 10 błędnych prób z adresu IP blokuje go na 15 min (tylko w pamięci)
      for (const [k, v] of this.bad) if (now - v.t > 15 * 60000) this.bad.delete(k);
      const v = this.bad.get(m.ip);
      if (v && v.n >= 10) return Response.json({ blokada: true });
      if (!m.ok) { this.bad.set(m.ip, { n: (v ? v.n : 0) + 1, t: now }); return Response.json({}); }
      const od = new Date(now - (m.dni - 1) * 864e5).toISOString().slice(0, 10), dni = [];
      for (const [k, d] of await this.ctx.storage.list({ prefix: "h:", start: "h:" + od })) if (k.slice(2) !== this.day) dni.push({ dzien: k.slice(2), ...d });
      dni.push({ dzien: this.day, ...this.h });
      return Response.json({ dzis: this.day, limit: L.neurony, zuzyte: g("n"), wyczerpana: pusta || L.neurony - g("n") < 200, reset, dni });
    }
    if (m.op === "settle") {
      this.wait = Math.max(0, this.wait - m.est);
      c.n = g("n") + m.used; if (m.full) c.full = now + 30 * 60000;
      const h = this.h; h.o += m.oceny; h.b += m.bledy; h.n += m.used;
      await this.ctx.storage.put("h:" + this.day, h); await save();
      for (const [k, data] of m.store) { if (this.cache.size >= 300) this.cache.delete(this.cache.keys().next().value); this.cache.set(k, { t: now, data }); }
      return Response.json({ ok: true, reset });
    }
    // op: take
    const odmowa = async () => { this.h.l += m.n; if (now - this.hSave > 60000) { this.hSave = now; await this.ctx.storage.put("h:" + this.day, this.h); } };   // zapis najwyżej raz na minutę
    if (pusta || L.neurony - g("n") < m.min) { await odmowa(); return Response.json({ ok: false, limit: true, reset, error: MSG_LIMIT }); }
    if (left() < m.est) { await odmowa(); return Response.json({ ok: false, reset, error: "Ze wspólnej dziennej puli ocen AI zostało za mało na tę ocenę. Spróbuj za chwilę albo po odnowieniu puli." }); }
    this.minute = this.minute.filter(t => now - t < 60000);
    if (this.minute.length + m.n > L.perMin) return Response.json({ ok: false, error: "Teraz ocenia dużo osób naraz. Spróbuj ponownie za minutę.", retryAfter: 60 });
    this.wait += m.est; for (let i = 0; i < m.n; i++) this.minute.push(now);
    return Response.json({ ok: true });
  }
}
