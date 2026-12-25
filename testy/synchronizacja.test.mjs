/* Synchronizacja dwóch urządzeń przez lokalną kopię serwera (ai-worker, bez AI i bez konta Cloudflare).
   Najpierw „stary” serwer, który nie zna wydruków – sprawdza, że kolejność wdrożenia niczego nie gubi. Potrzebne raz: npm install w ai-worker/. */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { czekaj, katalogTymczasowy, REPO, uruchom, zatrzymaj } from "./narzedzia.mjs";
export const ekrany = ["komputer"];
const WR = join(REPO, "ai-worker/node_modules/wrangler/bin/wrangler.js");
export const pomin = () => existsSync(WR) ? "" : "brak ai-worker/node_modules – uruchom raz `npm install` w ai-worker/";
export default async function ({ w, port, nowa }) {
  const zyje = () => fetch("http://127.0.0.1:8787/limity").then(() => true, () => false);
  if (await zyje()) throw new Error("Port 8787 jest zajęty (działa `wrangler dev`?). Zatrzymaj go i spróbuj ponownie.");
  const kat = katalogTymczasowy("serwer");
  for (const v of ["stary", "nowy"]) {
    mkdirSync(join(kat, v)); cpSync(join(REPO, "ai-worker/src"), join(kat, v, "src"), { recursive: true });
    writeFileSync(join(kat, v, "wrangler.toml"), readFileSync(join(REPO, "ai-worker/wrangler.toml"), "utf8").replace(/\r/g, "").replace(/\[ai\]\nbinding = "AI"\n/, "").replace(/ALLOWED_ORIGINS = ".*"/, `ALLOWED_ORIGINS = "http://localhost:${port}"`));
  }
  const f = join(kat, "stary/src/sync.js"), s = readFileSync(f, "utf8"), st = s.replace("|^p:[0-9a-z]{4,16}$", "").replace(", p: 1 }", " }"); if (st.length > s.length - 25) throw new Error("Zmienił się sync.js – popraw przygotowanie starego serwera w tym teście."); writeFileSync(f, st);
  const serwer = async v => { const p = uruchom(process.execPath, [WR, "dev", "--local", "--ip", "127.0.0.1", "--port", "8787", "--persist-to", join(kat, "stan")], { cwd: join(kat, v), env: { ...process.env, WRANGLER_SEND_METRICS: "false" } }); for (let i = 0; i < 120; i++) { if (await zyje()) return p; await czekaj(250); } throw new Error("Lokalny serwer synchronizacji nie wstał."); };
  const adres = `http://localhost:${port}/index.html?ai=local`, [srv, A, B] = await Promise.all([serwer("stary"), nowa("komputer", adres), nowa("telefon", adres)]);
  const sync = async (...l) => { for (const x of l) { const e = await x.ev(`(async()=>{for(let i=0;i<80&&syncBusy;i++)await new Promise(r=>setTimeout(r,100));const e=await syncRun();clearTimeout(syncT);return e?e.message:""})()`); if (e) throw new Error("Synchronizacja: " + e); } };
  const lista = x => x.ev("loadPrints().map(p=>p.nr+':'+prnName(p)).join('|')"), wydruk = (a, b, n) => `savePrint({ids:TASKS.slice(${a},${b}).map(t=>t.id),name:"${n}",k:"",level:"podstawowy",grid:true,card:false})`;
  const nazwij = (x, a, b, n) => x.ev(`(async()=>{openGo("print",goPrn);goPL.open=true;await new Promise(r=>setTimeout(r,150));editPrint(prnHash(TASKS.slice(${a},${b}).map(t=>t.id)));prnIn.value="${n}";endEdit(true)})()`);
  await A.ev(wydruk(0, 5, "A")); await B.ev(wydruk(10, 15, "B"));
  await A.ev(`syncStart(syncNewCode(),"nowy")`); await A.ev("setDone(TASKS[0].id,true)"); await sync(A); await B.ev(`syncStart("${await A.ev("syncState().code")}","dolacz")`);
  w.ok("stary serwer: zrobione zadania przechodzą, wydruki zostają na miejscu", await B.ev("isDone(TASKS[0].id)") && await lista(A) === "1:A" && await lista(B) === "1:B", [await lista(A), await lista(B)]);
  zatrzymaj(srv); await czekaj(500); await serwer("nowy"); await sync(A, B, A);
  w.ok("po wdrożeniu oba urządzenia mają oba wydruki, każdy z numerem z kartki", [await lista(A), await lista(B)].every(l => l.split("|").sort().join() === "1:A,1:B"), [await lista(A), await lista(B)]);
  await nazwij(B, 0, 5, "Środa"); await sync(B, A); w.ok("zmiana nazwy przechodzi", (await lista(A)).includes("1:Środa") && (await lista(A)).includes("1:B"), await lista(A));
  await nazwij(A, 0, 5, "wcześniej"); await czekaj(30); await nazwij(B, 0, 5, "później"); await sync(B, A, B); w.ok("konflikt nazw: wygrywa późniejsza", (await lista(A)).includes("później") && (await lista(B)).includes("później"), [await lista(A), await lista(B)]);
  await A.ev(`goPLl.querySelector('[data-prx="'+prnHash(TASKS.slice(10,15).map(t=>t.id))+'"]').click()`); await A.az("loadPrints().length===1", 2000); await sync(A, B); w.ok("usunięcie przechodzi", await lista(B) === "1:później", await lista(B));
  await A.ev(`(async()=>{for(let i=0;i<32;i++){savePrint({ids:TASKS.slice(40+i*3,43+i*3).map(t=>t.id),name:"m",k:"",level:"",grid:true,card:false});await new Promise(r=>setTimeout(r,3))}})()`); await sync(A, B, A);
  w.ok("limit 30 wydruków, ta sama lista na obu", await A.ev("loadPrints().length") === 30 && await lista(A) === await lista(B));
  w.ok("zrobione zadania bez zmian, kolejka pusta", await A.ev("done.size===1&&!Object.keys(syncQueue()).length") && await B.ev("done.size===1"));
  w.ok("niepoprawne dane z serwera są odrzucane", await B.ev(`(()=>{const n=loadPrints().length,ids=TASKS.slice(200,203).map(t=>t.id),h=prnHash(ids);syncApply([{k:"p:"+h,v:{ids:["<img>"],nr:1}},{k:"p:zzzzzz",v:{ids,nr:1,t:9e12}},{k:"p:"+h,v:5},{k:"p:"+h,v:{ids,nr:-1}}]);return loadPrints().length===n&&!loadPrints().some(p=>p.id===h)})()`));
}
