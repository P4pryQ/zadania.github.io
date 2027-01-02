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
  for (const v of ["stary", "sredni", "nowy"]) {
    mkdirSync(join(kat, v)); cpSync(join(REPO, "ai-worker/src"), join(kat, v, "src"), { recursive: true });
    writeFileSync(join(kat, v, "wrangler.toml"), readFileSync(join(REPO, "ai-worker/wrangler.toml"), "utf8").replace(/\r/g, "").replace(/\[ai\]\nbinding = "AI"\n/, "").replace(/ALLOWED_ORIGINS = ".*"/, `ALLOWED_ORIGINS = "http://localhost:${port}"`));
  }
  const bez = (v, ...zm) => { const f = join(kat, v, "src/sync.js"); let s = readFileSync(f, "utf8"); for (const [a, b] of zm) { if (!s.includes(a)) throw new Error("Zmienił się sync.js – popraw przygotowanie starego serwera w tym teście."); s = s.replace(a, () => b); } writeFileSync(f, s); };
  const US = "|^s:[A-Za-z]{1,20}$|^g:\\d{4}-\\d\\d-\\d\\d$";   // stary: bez wydruków, ustawień i dni; sredni: bez ustawień i dni
  bez("stary", [US, ""], ["|^p:[0-9a-z]{4,16}$", ""], [", p: 2 }", " }"]); bez("sredni", [US, ""], [", p: 2 }", ", p: 1 }"]);
  const serwer = async v => { const p = uruchom(process.execPath, [WR, "dev", "--local", "--ip", "127.0.0.1", "--port", "8787", "--persist-to", join(kat, "stan")], { cwd: join(kat, v), env: { ...process.env, WRANGLER_SEND_METRICS: "false" } }); for (let i = 0; i < 120; i++) { if (await zyje()) return p; await czekaj(250); } throw new Error("Lokalny serwer synchronizacji nie wstał."); };
  const adres = `http://localhost:${port}/index.html?ai=local`, [srv, A, B] = await Promise.all([serwer("stary"), nowa("komputer", adres), nowa("telefon", adres)]);
  const sync = async (...l) => { for (const x of l) { const e = await x.ev(`(async()=>{for(let i=0;i<80&&syncBusy;i++)await new Promise(r=>setTimeout(r,100));const e=await syncRun();clearTimeout(syncT);return e?e.message:""})()`); if (e) throw new Error("Synchronizacja: " + e); } };
  const lista = x => x.ev("loadPrints().map(p=>p.nr+':'+prnName(p)).join('|')"), wydruk = (a, b, n) => `savePrint({ids:TASKS.slice(${a},${b}).map(t=>t.id),name:"${n}",k:"",level:"podstawowy",grid:true,card:false})`;
  const nazwij = (x, a, b, n) => x.ev(`(async()=>{openGo("print",goPrn);goPL.open=true;await new Promise(r=>setTimeout(r,150));editPrint(prnHash(TASKS.slice(${a},${b}).map(t=>t.id)));prnIn.value="${n}";endEdit(true)})()`);
  await A.ev(wydruk(0, 5, "A")); await B.ev(wydruk(10, 15, "B"));
  await A.ev(`syncStart(syncNewCode(),"nowy")`); await A.ev("setDone(TASKS[0].id,true)"); await sync(A); await B.ev(`syncStart("${await A.ev("syncState().code")}","dolacz")`);
  w.ok("stary serwer: zrobione zadania przechodzą, wydruki zostają na miejscu", await B.ev("isDone(TASKS[0].id)") && await lista(A) === "1:A" && await lista(B) === "1:B", [await lista(A), await lista(B)]);
  zatrzymaj(srv); await czekaj(500); const srv2 = await serwer("sredni"); await sync(A, B, A);
  w.ok("po wdrożeniu oba urządzenia mają oba wydruki, każdy z numerem z kartki", [await lista(A), await lista(B)].every(l => l.split("|").sort().join() === "1:A,1:B"), [await lista(A), await lista(B)]);
  await nazwij(B, 0, 5, "Środa"); await sync(B, A); w.ok("zmiana nazwy przechodzi", (await lista(A)).includes("1:Środa") && (await lista(A)).includes("1:B"), await lista(A));
  await nazwij(A, 0, 5, "wcześniej"); await czekaj(30); await nazwij(B, 0, 5, "później"); await sync(B, A, B); w.ok("konflikt nazw: wygrywa późniejsza", (await lista(A)).includes("później") && (await lista(B)).includes("później"), [await lista(A), await lista(B)]);
  await A.ev(`goPLl.querySelector('[data-prx="'+prnHash(TASKS.slice(10,15).map(t=>t.id))+'"]').click()`); await A.az("loadPrints().length===1", 2000); await sync(A, B); w.ok("usunięcie przechodzi", await lista(B) === "1:później", await lista(B));
  await A.ev(`(async()=>{for(let i=0;i<32;i++){savePrint({ids:TASKS.slice(40+i*3,43+i*3).map(t=>t.id),name:"m",k:"",level:"",grid:true,card:false});await new Promise(r=>setTimeout(r,3))}})()`); await sync(A, B, A);
  w.ok("limit 30 wydruków, ta sama lista na obu", await A.ev("loadPrints().length") === 30 && await lista(A) === await lista(B));
  w.ok("zrobione zadania bez zmian, kolejka pusta", await A.ev("done.size===1&&!Object.keys(syncQueue()).length") && await B.ev("done.size===1"));
  w.ok("niepoprawne dane z serwera są odrzucane", await B.ev(`(()=>{const n=loadPrints().length,ids=TASKS.slice(200,203).map(t=>t.id),h=prnHash(ids);syncApply([{k:"p:"+h,v:{ids:["<img>"],nr:1}},{k:"p:zzzzzz",v:{ids,nr:1,t:9e12}},{k:"p:"+h,v:5},{k:"p:"+h,v:{ids,nr:-1}}]);return loadPrints().length===n&&!loadPrints().some(p=>p.id===h)})()`));

  /* ustawienia i dni celu: najpierw serwer, który ich nie zna, potem nowy */
  const d = n => `dayISO(new Date(Date.now()-${n}*864e5))`, cel = x => x.ev(`({t:$("glT").textContent,s:$("glS").textContent,ust:[SET.goal,SET.cd,SET.near,SET.min].join(),n:dayCnt(dayLoad().ids)})`), q = x => x.ev("Object.keys(syncQueue()).length");
  const dni = (x, h) => x.ev(`(()=>{const o=dayLoad();for(const[k,v]of ${h})o.h[k]=v;store.set(DAY_KEY,JSON.stringify(o));updGoal()})()`);
  for (const x of [A, B]) await x.ev(`store.del(DAY_KEY);store.del(SET_KEY);store.del(SET_T_KEY);Object.assign(SET,SET_DEF);1`);
  await dni(A, `[[${d(1)},[5,5]],[${d(2)},[7,5]]]`); await dni(B, `[[${d(1)},[2,0]],[${d(3)},[6,5]]]`);
  await A.ev(`saveSet("goal",5);saveSet("cd","pr");saveSet("theme","dark");saveSet("font",125);dayAdd(["a1","a2","wsp"])`); await B.ev(`saveSet("near",false);dayAdd(["b1","wsp"]);dayAdd(["b2"],2)`); await sync(A, B, A);
  let a = await cel(A), b = await cel(B); w.ok("serwer bez ustawień i dni: nic nie ginie i nic nie przechodzi", a.ust === "5,pr,true,180" && b.ust === "0,pp,false,180" && a.n === 3 && b.n === 3 && !await q(A), [a, b]);
  zatrzymaj(srv2); await czekaj(500); await serwer("nowy"); await sync(A, B, A, B); a = await cel(A); b = await cel(B);
  w.ok("po wdrożeniu: ustawienia złączone, zadania z dwóch urządzeń zsumowane bez powtórzeń, wspólna seria", JSON.stringify(a) === JSON.stringify(b) && a.ust === "5,pr,false,180" && a.n === 5 && a.s === "4 dni z rzędu · rekord", [a, b]);
  const wyg = x => x.ev(`SET.theme+SET.font+(document.documentElement.dataset.theme||"")`);
  await B.ev(`syncApply([{k:"s:theme",v:"light"},{k:"s:font",v:112}],true)`); w.ok("motyw i wielkość tekstu zostają osobne na każdym urządzeniu", await wyg(A) === "dark125dark" && await wyg(B) === "auto100" && await A.ev(`syncItem("s:theme",1)===null`), [await wyg(A), await wyg(B)]);
  await B.ev(`dayDel("b2")`); await sync(B, A); w.ok("cofnięte „Zrobione” zmniejsza licznik na obu", (await cel(A)).n === 4, await cel(A));
  await A.ev(`dayAdd(["b2"],2)`); await sync(A, B); w.ok("ponowne „Zrobione” też przechodzi", (await cel(B)).n === 5, await cel(B));
  await A.ev(`dayAdd(["x1"])`); await B.ev(`dayAdd(["y1"])`); await A.ev(`saveSet("goal",10)`); await czekaj(30); await B.ev(`dayAdd(["y2"])`); await sync(A, B, A, B); a = await cel(A); b = await cel(B);
  w.ok("zmiany bez połączenia na obu naraz: suma i nowy cel", a.n === 8 && b.n === 8 && b.t === "Dzisiaj: 8 z 10 zadań" && a.t === b.t && await A.ev(`dayLoad().h[${d(0)}].join()`) === "8,10" && await B.ev(`dayLoad().h[${d(0)}].join()`) === "8,10", [a, b]);
  await A.ev(`saveSet("min",210)`); await czekaj(30); await B.ev(`saveSet("min",240)`); await sync(B, A, B); w.ok("konflikt ustawień: wygrywa późniejsza zmiana", await A.ev("SET.min") === 240 && await B.ev("SET.min") === 240);
  const C = await nowa("telefon", adres); await C.ev(`syncStart("${await A.ev("syncState().code")}","dolacz")`); await sync(C, A); const c = await cel(C);
  w.ok("nowe urządzenie dostaje ustawienia i serię, a jego domyślne niczego nie zmieniają", c.ust === "10,pr,false,240" && c.n === 8 && c.s === (await cel(A)).s && (await cel(A)).ust === c.ust, c);
  const wcz = `(()=>{const o=dayLoad();o.p[${d(1)}]={w1:1};o.h[${d(1)}]=[5,5];return JSON.stringify(dayClean({...o,d:${d(1)},ids:{w2:1}}))})()`;
  w.ok("po północy zadania z wczoraj zostają do zsumowania", await A.ev(`(()=>{const s=store.get(DAY_KEY);store.set(DAY_KEY,${wcz});const o=dayLoad();store.set(DAY_KEY,s);return!Object.keys(o.ids).length&&o.p[${d(1)}].w2===1})()`));
  await A.ev(`dayClear()`); await sync(A, B, C, A); const cz = await Promise.all([A, B, C].map(x => x.ev(`Object.values(dayLoad().h).filter(x=>x[0]).length+"/"+dayCnt(dayLoad().ids)`))); w.ok("wyczyszczenie przechodzi i dni nie wracają", cz.every(x => x === "0/0"), cz);
  await B.ev(`dayAdd(["po"])`); await sync(B, A); w.ok("po wyczyszczeniu liczy się od nowa", (await cel(A)).n === 1, await cel(A));
  w.ok("niepoprawne ustawienia i dni są odrzucane", await A.ev(`(()=>{const s=JSON.stringify(SET);syncApply([{k:"s:theme",v:"<img>"},{k:"s:goal",v:7},{k:"s:constructor",v:1},{k:"g:x",v:{n:5,g:5}},{k:"g:2026-01-01",v:5},{k:"g:2026-01-02",v:{ids:{"<img>":1},n:"5",c:0}}]);return JSON.stringify(SET)===s&&!dayLoad().h["2026-01-01"]&&!dayLoad().h["2026-01-02"]})()`));
  await sync(A, B, C, A, B, C); w.ok("kolejki są puste (bez pętli wysyłania)", !await q(A) && !await q(B) && !await q(C), [await q(A), await q(B), await q(C)]);
}
