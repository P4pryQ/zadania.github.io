/* Sprawdza jakość ocen na przykładach z przypadki.mjs przez lokalny serwer (zużywa PRAWDZIWY dzienny limit:
   ok. 90 neuronów na przykład, całość ok. 3500 z 10 000).
     npx wrangler dev                       (w drugim oknie, port 8787)
     node test/ocena.mjs [wszystkie|nowe|trudne|numer,numer…] [adres] [plik.json]
   Wymaga build/tasks.clean.json (python clean_tasks.py). */
import fs from "node:fs";
import C from "./przypadki.mjs";
const [sel = "wszystkie", url = "http://localhost:8787", plik] = process.argv.slice(2);
const T = new Map(JSON.parse(fs.readFileSync(new URL("../../build/tasks.clean.json", import.meta.url), "utf8")).map(t => [t.id, t]));
const fig = s => String(s || "").replace(/\[\[FIG:[^\]]+\]\]/g, "(rysunek)"), norm = s => String(s).replace(/[\s$]/g, "");
const nr = /^[\d,]+$/.test(sel) ? sel.split(",").map(Number) : null;
const q = C.map((c, i) => ({ ...c, i })).filter(c => nr ? nr.includes(c.i) : sel === "nowe" ? c.nowe : sel === "trudne" ? c.hard : true);
const total = q.length, ms = [], out = []; let ok = 0, sum = 0, stop = false;
await Promise.all([...Array(6)].map(async () => {
  let c; while (!stop && (c = q.shift())) {
    const t = T.get(c.id), t0 = Date.now();
    const item = { id: t.id, points: t.points, hitK: c.hit?.[0], hitN: c.hit?.[1], question: fig(t.question), answer: t.type === "proof" ? "(dowód)" : fig(t.answer), solution: fig(t.solution), result: c.result, work: c.work };
    const r = await fetch(url + "/ocen", { method: "POST", headers: { Origin: "http://localhost:8000" }, body: JSON.stringify({ items: [item] }) }), d = await r.json();
    if (!r.ok) { console.log(`BŁĄD #${c.i} ${c.n}: ${r.status} ${d.error}`); if (d.limit) stop = true; continue; }
    const o = d.oceny[0], zle = []; ms.push(Date.now() - t0); sum += d.neurony || 0;
    if (!c.s.includes(o.status)) zle.push("status"); if (o.punkty < c.p[0] || o.punkty > c.p[1]) zle.push("punkty"); if (c.e && !c.e.some(e => norm(o.blad).includes(norm(e)))) zle.push("cytat");
    if (!zle.length) ok++; out.push({ nr: c.i, nazwa: c.n, zle, ...o });
    console.log(`${zle.length ? "ŹLE [" + zle + "]" : "ok"} #${c.i} ${c.n}: ${o.status} ${o.punkty}/${t.points} (oczekiwane ${c.s.join("/")} ${c.p.join("–")}) | ${o.blad}${zle.length ? " | " + o.wyjasnienie : ""}`);
  }
}));
ms.sort((a, b) => a - b); if (plik) fs.writeFileSync(plik, JSON.stringify(out, null, 1));
console.log(`\nTrafne: ${ok}/${total}, neurony: ${Math.round(sum)} (śr. ${Math.round(sum / (ms.length || 1))}), czas: mediana ${ms[ms.length >> 1]} ms, najdłużej ${ms.at(-1)} ms`);
