/* Testy strony: node testy/uruchom.mjs            – wszystkie (ok. minuty)
                 node testy/uruchom.mjs wydruk     – tylko grupy z tym słowem w nazwie
   Wymagania: Node 22+, Chrome (albo CHROME=<ścieżka>), internet (MathJax). Kod wyjścia 1 = jest błąd. */
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { posprzataj, przegladarka, serwerStrony, wyniki } from "./narzedzia.mjs";

const NARAZ = 3, LIMIT = 180000, kat = dirname(fileURLToPath(import.meta.url)), filtr = process.argv.slice(2);   // najwyżej trzy grupy naraz, żeby nie obciążać komputera
if (typeof WebSocket === "undefined") { console.error("Potrzebny Node 22 lub nowszy."); process.exit(1); }
process.on("SIGINT", async () => { await posprzataj(); process.exit(1); });
const start = Date.now(), srv = await serwerStrony(), zadania = []; let bledy = 0, ile = 0;
for (const f of readdirSync(kat).filter(f => f.endsWith(".test.mjs"))) {
  const m = await import(pathToFileURL(join(kat, f))), nazwa = f.replace(".test.mjs", ""), powod = m.pomin && m.pomin();
  for (const ekran of m.ekrany) { const pelna = m.ekrany.length > 1 ? nazwa + " · " + ekran : nazwa; if (!filtr.length || filtr.some(x => pelna.includes(x))) zadania.push({ pelna, ekran, m, powod }); }
}
zadania.sort((a, b) => (b.pelna === "synchronizacja") - (a.pelna === "synchronizacja"));   // najdłuższa grupa zaczyna pierwsza
if (!zadania.length) { console.error("Nie ma takiej grupy testów."); srv.zamknij(); process.exit(1); }
async function grupa({ pelna, ekran, m, powod }) {
  if (powod) { console.log(`\n– ${pelna}: POMINIĘTE (${powod})`); return; }
  const w = wyniki(), t = Date.now(), otwarte = [], strona = `http://127.0.0.1:${srv.port}/index.html`; let stoper;
  const nowa = async (e, a) => { const p = await przegladarka(w, e, a); otwarte.push(p); return p; };
  try {
    await Promise.race([(async () => m.default({ w, ekran, port: srv.port, strona, nowa, p: m.default.length && /\bp\b/.test(String(m.default).split(")")[0]) ? await nowa(ekran, strona) : null }))(),
      new Promise((_, r) => { stoper = setTimeout(() => r(new Error("Przekroczony limit czasu " + LIMIT / 1000 + " s")), LIMIT); })]);
  } catch (e) { w.ok("test przerwany", false, e.stack || e.message); }
  clearTimeout(stoper); otwarte.forEach(p => p.zamknij());
  const zle = w.l.filter(x => !x.ok); bledy += zle.length; ile += w.l.length;
  console.log(`\n${zle.length ? "✗" : "✓"} ${pelna} (${((Date.now() - t) / 1000).toFixed(1)} s)\n` + w.l.map(x => `  ${x.ok ? "✓" : "✗"} ${x.nazwa}${x.szczegol ? "\n      " + x.szczegol : ""}`).join("\n"));
}
const kolejka = zadania.slice(); await Promise.all(Array.from({ length: NARAZ }, async () => { while (kolejka.length) await grupa(kolejka.shift()); }));
srv.zamknij(); await posprzataj();
const pom = zadania.filter(z => z.powod).length;
console.log(`\n${bledy ? "BŁĘDY: " + bledy + " z " + ile : "Wszystko działa: " + ile + " sprawdzeń"}${pom ? `, pominięte grupy: ${pom}` : ""} (${((Date.now() - start) / 1000).toFixed(0)} s)`);
process.exit(bledy ? 1 : 0);
