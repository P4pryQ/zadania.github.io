/* Lista zadań: części 18.1 / 18.2, powiększanie rysunków i wzorów, zakładki ze sposobami. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  /* części zadania */
  const [a, b] = await p.ev(`(()=>{const t=TASKS.find(t=>t.number.endsWith(".1")&&sibsOf(t,t.sheet).length===2&&hasSimilar(t));return sibsOf(t,t.sheet).map(x=>x[0])})()`);
  await p.ev(`F={...DEFAULT_FILTERS,only:${JSON.stringify(a)}};applyFilters()`); await p.klik(".card [data-sim]"); await p.klik(".card .zcz button:nth-of-type(2)");
  await p.az(`!document.querySelector(".mjw")`);
  const k = await p.ev(`(()=>{const c=document.querySelector(".card");return{id:c.dataset.id,podobne:!!document.querySelector(".sim"),surowe:c.querySelector(".d").textContent.includes("$"),fokus:document.activeElement.dataset.part}})()`);
  w.ok("przycisk pokazuje drugą część, wzory są złożone, „podobne” się zwijają", k.id === b && !k.podobne && !k.surowe && k.fokus === b, k);
  await p.ev(`document.querySelector(".card .chk input").click()`); w.ok("„Zrobione” dotyczy pokazanej części", await p.ev(`isDone(${JSON.stringify(b)})&&!isDone(${JSON.stringify(a)})`));
  await p.klik(".card .zcz button:nth-of-type(1)"); w.ok("powrót do pierwszej części", await p.ev(`document.querySelector(".card").dataset.id`) === a);

  /* plakietka podstawy programowej: powód dopiero po kliknięciu, na liście i w trybie nauki */
  for (const s of ["poza", "granica"]) {
    await p.ev(`F={...DEFAULT_FILTERS,only:TASKS.find(t=>t.core&&t.core.s==="${s}").id};applyFilters()`);
    const st = () => p.ev(`(()=>{const b=document.querySelector("#list [data-core]"),n=document.querySelector("#list .corn");return{plakietka:b.getClientRects().length>0,tekst:b.textContent,powod:n.getClientRects().length>0,aria:b.getAttribute("aria-expanded")}})()`);
    const c0 = await st(); await p.klik("#list [data-core]"); const c1 = await st(); await p.klik("#list [data-core]"); const c2 = await st();
    w.ok(`plakietka „${c0.tekst}” pokazuje i chowa powód`, c0.plakietka && !c0.powod && c1.powod && c1.aria === "true" && !c2.powod && c2.aria === "false", { c0, c1, c2 });
  }
  if (p.dotyk) {
    const q = await p.ev(`(()=>{const b=document.querySelector("#list [data-core]");b.scrollIntoView({block:"center",behavior:"instant"});const r=b.getBoundingClientRect(),z=document.querySelector("#list .bd:not(.cor)").getBoundingClientRect();return{x:r.left+r.width/2,y:r.top-9,h:r.height,hz:z.height}})()`);
    await p.punkt(q.x, q.y); w.ok("plakietka jest tak niska jak inne, a dotknięcie 9 px nad nią też działa", Math.abs(q.h - q.hz) < 2 && await p.ev(`!document.querySelector("#list .corn").hidden`), q);
  }
  await p.ev(`S={list:[TASKS.find(t=>t.core)],i:0,ok:0,bad:0,res:[]};$("study").hidden=false;renderStudy()`);
  const n0 = await p.ev(`document.querySelector("#studyBody .corn").hidden`); await p.klik("#studyBody [data-core]");
  w.ok("w trybie nauki powód też jest schowany do kliknięcia", n0 && await p.ev(`document.querySelector("#studyBody .corn").getClientRects().length>0`)); await p.ev("closeStudy()");

  /* rysunek: otwiera się cały, na telefonie na szerokość ekranu; dopiero potem przybliżanie */
  await p.ev(`F={...DEFAULT_FILTERS,only:TASKS.find(t=>/\\[\\[FIG/.test(t.question)&&t.type!=="pf").id};applyFilters()`); await p.az(`document.querySelector("#list img.fi")?.naturalWidth>0`);
  await p.klik("#list img.fi"); await czekajNaOkno(p);
  const rys = () => p.ev(`(()=>{const r=izImg.getBoundingClientRect();return{otwarte:!izBg.hidden,k:izK,lewo:Math.round(r.left),szer:Math.round(r.width),ekran:innerWidth,wys:Math.round(r.height)}})()`), r1 = await rys();
  w.ok("rysunek otwiera się cały, bez przybliżenia", r1.otwarte && r1.k === 1 && r1.lewo >= 0 && r1.szer <= r1.ekran && (!p.dotyk || r1.szer === r1.ekran || r1.wys >= 700), r1);
  await p.klik("#izImg"); const r2 = await rys(); w.ok("kolejne dotknięcie przybliża", r2.k > 1.5, r2);
  await p.klik("#izImg"); w.ok("następne pokazuje cały rysunek", (await rys()).k === 1); await p.klawisz("Escape"); w.ok("Escape zamyka rysunek", await p.ev("izBg.hidden"));

  /* wzory: granice, a na telefonie także dotknięcie tuż obok */
  await p.ev(`(async()=>{const d=document.createElement("div");d.id="tt";d.style.cssText="position:absolute;left:10px;top:0;width:95%;background:#fff;z-index:9;padding:150px 0";
    d.innerHTML=["\\\\lim_{x\\\\to 2^{-}}(x+3)","\\\\lim_{n\\\\to+\\\\infty}a_n","\\\\frac{1}{2}+x","x+2^{10}","\\\\log_{2}8+1"].map(x=>"<p style='margin:40px 0'>$"+x+"$</p><p style='margin:40px 0'>\\\\["+x+"\\\\]</p>").join("");document.body.appendChild(d);scrollTo(0,0);await MathJax.typesetPromise([d]);
    window.G=[...d.querySelectorAll(ZOOM_SEL)].filter(g=>!g.parentNode.closest(ZOOM_SEL))})()`);
  const n = await p.ev("G.length"), zle = [], obok = [];
  for (let i = 0; i < n; i++) {
    const [x, y, dol] = await p.ev(`(async()=>{hideFrac();const g=G[${i}];g.scrollIntoView({block:"center",behavior:"instant"});await new Promise(r=>setTimeout(r,120));const z=(g.children[1]||g).querySelector("path,use,rect")||g,r=z.getBoundingClientRect(),q=g.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,q.bottom+9]})()`);
    const trafil = `!!fracCur&&fracCur===G[${i}]&&!fracTip.hidden`;
    if (p.dotyk) await p.punkt(x, y); else await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    if (!await p.az(trafil, 600)) zle.push(i);
    if (p.dotyk) { await p.ev("hideFrac()"); await p.punkt(x, dol); if (!await p.az(trafil, 600)) obok.push(i); }
  }
  w.ok("granice, ułamki, potęgi i indeksy się powiększają", n >= 10 && !zle.length, { n, zle }); if (p.dotyk) w.ok("działa też dotknięcie 9 px obok wzoru", !obok.length, obok);
  await p.ev("tt.remove();hideFrac()");

  /* sposoby rozwiązania na zakładkach */
  await p.ev("loadSolutions()"); await p.ev(`F={...DEFAULT_FILTERS,only:TASKS.find(t=>splitWays(t.solution||"")).id};applyFilters();[...document.querySelectorAll(".card details")].at(-1).open=true`);
  await p.klik('.spn [role="tab"]:nth-of-type(2)'); await p.az(`!document.querySelector(".spw")`);
  const s = await p.ev(`(()=>{const l=[...document.querySelectorAll(".spp")];return{widoczne:l.map(x=>!x.hidden),surowe:l[1].textContent.includes("$")}})()`); w.ok("zakładka pokazuje drugi sposób", s.widoczne[1] && s.widoczne.filter(Boolean).length === 1 && !s.surowe, s);
  /* „Ucz się”: kilka trudności naraz */
  await p.klik("#goStudy"); const tr = () => p.ev(`({wcisniete:[...goD.children].filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>b.textContent).join(),pula:[...new Set(goPool().map(t=>t.difficulty))].sort().join(),fokus:document.activeElement.textContent})`);
  const wszystkie = (await tr()).wcisniete, d = i => p.klik(`#goD button:nth-of-type(${i})`);
  await d(2); await d(3); const t1 = await tr(); w.ok("nauka: łatwe i średnie razem", t1.wcisniete === "łatwe,średnie" && t1.pula === "łatwe,średnie" && t1.fokus === "średnie", t1);
  await p.klik("#goCancel"); await p.ev("go.diff=[];loadGo()"); await p.klik("#goStudy"); const t2 = await tr(); w.ok("nauka: wybór trudności jest pamiętany", t2.wcisniete === "łatwe,średnie", t2);
  await d(2); const t3 = await tr(); w.ok("nauka: ponowne kliknięcie odznacza", t3.wcisniete === "średnie" && t3.pula === "średnie" && t3.fokus === "łatwe", t3);
  await d(3); const t4 = await tr(); w.ok("nauka: nic nie zaznaczone to wszystkie", t4.wcisniete === wszystkie && t4.pula.split(",").length === 3, t4);
  await d(2); await d(3); await d(4); const t5 = await tr(); w.ok("nauka: komplet to wszystkie", t5.wcisniete === wszystkie && t5.pula.split(",").length === 3, t5);
  await p.klik("#goCancel");
  w.ok("strona nie wystaje poza ekran", await p.ev("document.documentElement.scrollWidth<=innerWidth"));
}
const czekajNaOkno = p => p.az("!izBg.hidden", 3000);
