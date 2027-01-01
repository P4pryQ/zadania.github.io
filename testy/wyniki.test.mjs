/* Sprawdzanie wyników zadań otwartych: równoważne zapisy, „Prawie” (przybliżenia) i odrzucanie złych odpowiedzi. */
export const ekrany = ["komputer", "telefon"];
const DOBRE = [["0,5", "$\\frac{1}{2}$"], ["-3,3", "$x=-3$ lub $x=3$"], ["3,-3", "$x=-3$ lub $x=3$"], ["-0,5,1", "$x=-\\frac{1}{2}$, $x=1$"], ["4,16", "$a=4$, $V=16$"], ["x1=-3, x2=3", "$x=-3$ lub $x=3$"], ["x=-3 v x=3", "$x=-3$ lub $x=3$"],
  ["25/3", "$8\\frac{1}{3}$ cm"], ["8 1/3", "$8\\frac{1}{3}$ cm"], ["0,5(4+2√3)", "$2+\\sqrt{3}$"], ["<0;2,25>", "$\\left[0,\\frac{9}{4}\\right]$"], ["(-∞;-6)∪<4;∞)", "$(-\\infty,-6)\\cup[4,+\\infty)$"], ["(2,25,0)", "$\\left(\\frac{9}{4},0\\right)$"],
  ["4 pierwiastki z 3", "$4\\sqrt{3}$"], ["243/7≈34,71", "$\\frac{243}{7}$"], ["12 960", "$12\\,960$"], ["2", "$\\sqrt[3]{8}$"], ["y=0,75x-0,75", "$y=\\frac{3}{4}(x-1)$"]];
const PRAWIE = [["34,71", "$\\frac{243}{7}$"], ["0,33", "$\\frac{1}{3}$"], ["x≈0,333", "$x=\\frac{1}{3}$"], ["6.93", "$4\\sqrt{3}$"], ["8,33", "$8\\frac{1}{3}$ cm"], ["-2; 0,67; 2", "$x=-2$ lub $x=\\frac{2}{3}$ lub $x=2$"], ["-2,24,2,24", "$x=-\\sqrt{5}$ lub $x=\\sqrt{5}$"], ["(0,67; 1)", "$\\left(\\frac{2}{3},1\\right)$"]];
const ZLE = [["0,3", "$\\frac{1}{3}$"], ["0,34", "$\\frac{1}{3}$"], ["6,92", "$4\\sqrt{3}$"], ["7", "$4\\sqrt{3}$"], ["0,02", "$\\frac{1}{64}$"], ["0,98", "$0{,}984$"], ["27", "$8\\frac{1}{3}$ cm"], ["81/3", "$8\\frac{1}{3}$ cm"], ["8", "$\\sqrt[3]{8}$"], ["3,3", "$x=-3$ lub $x=3$"], ["16,4", "$a=4$, $V=16$"],
  ["-3", "$x=-3$ lub $x=3$"], ["(0;2)", "$[0,2]$"], ["0,5", "$(0,5)$"], ["x<3", "$(-\\infty,2)$"], ["x1=-3, x2=4", "$x=-3$ lub $x=3$"], ["", "$1$"], [",", "$x=1$, $x=2$"]];
export default async function ({ w, p }) {
  const spr = async (nazwa, l, want) => { const z = await p.ev(`${JSON.stringify(l)}.filter(([u,c])=>answerVerdict(u,c)!==${JSON.stringify(want)}).map(([u,c])=>u+" | "+c+" -> "+answerVerdict(u,c))`); w.ok(nazwa, !z.length, z); };
  await spr("równoważne zapisy są dobre", DOBRE, "ok"); await spr("dobre przybliżenia to „Prawie”", PRAWIE, "near"); await spr("złe odpowiedzi są odrzucane", ZLE, "");
  const b = await p.ev(`(()=>{const o=TASKS.filter(t=>t.type==="open"),zle=[],zm=[];for(const t of o){if(answerVerdict(t.answer,t.answer)!=="ok")zle.push(t.id);
    const u=t.answer.replace(/\\d+(?!.*\\d)/s,m=>String(+m+1));if(u!==t.answer&&!/approx/.test(t.answer)&&answerVerdict(u,t.answer))zm.push(t.id+": "+u)}return{n:o.length,zle,zm}})()`);
  w.ok("każda odpowiedź z bazy pasuje do siebie", b.n > 600 && !b.zle.length, b.zle); w.ok("zmiana ostatniej liczby w odpowiedzi z bazy jest wykrywana", !b.zm.length, b.zm);

  /* nauka: „Prawie” zalicza i nie trafia do powtórki */
  const id = await p.ev(`(()=>{const t=TASKS.find(t=>t.type==="open"&&t.answer==="$\\\\frac{243}{7}$");startStudy([t]);return t.id})()`);
  const wpisz = async v => { await p.ev(`$("sIn").value=${JSON.stringify(v)}`); await p.klik("#sCheck"); };
  await wpisz("34,71"); const s = await p.ev(`({kl:document.querySelector("#sFb .fb").className,txt:document.querySelector("#sFb .fb").textContent,ok:S.res[0].ok,pow:inReview(${JSON.stringify(id)})})`);
  w.ok("nauka: „Prawie”, zaliczone, bez powtórki", s.kl === "fb near" && s.txt.includes("Prawie") && s.ok && !s.pow, s);
  await p.ev(`(()=>{saveView();const v=sess.get(VIEW_KEY);closeStudy();restoreStudy(v)})()`); w.ok("nauka: „Prawie” zostaje po odświeżeniu", await p.ev(`document.querySelector("#sFb .fb").className==="fb near"`));
  await p.ev(`startStudy([byId[${JSON.stringify(id)}]])`); await wpisz("34,81"); w.ok("nauka: zła wartość nadal jest błędem", await p.ev(`document.querySelector("#sFb .fb").className==="fb bad"&&inReview(${JSON.stringify(id)})`)); await p.ev("closeStudy()");

  /* podgląd „Odczytano: …”: ten sam odczyt co w sprawdzaniu, bez surowego LaTeX-a i bez zdradzania odpowiedzi */
  const roz = await p.ev(`${JSON.stringify([...DOBRE, ...PRAWIE])}.filter(([u])=>u!=="-0,5,1"&&u!=="(2,25,0)"&&u!=="-2,24,2,24").filter(([u,c])=>{const l=texAnswer(u);return!l||!["ok","near"].includes(answerVerdict(l.map(x=>"$"+x+"$").join("; "),c))&&!["-3,3","4,16"].includes(u)}).map(x=>x[0])`);
  w.ok("podgląd znaczy to samo co wpisany wynik", !roz.length, roz);
  const pisz = (sel, v) => p.ev(`(()=>{const f=document.querySelector(${JSON.stringify(sel)});f.focus();f.value=${JSON.stringify(v)};f.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  const pv = () => p.ev(`(()=>{const b=$("pv");return{widac:!b.hidden,txt:b.textContent,wzory:b.querySelectorAll("mjx-container").length,ile:b.children.length,szer:b.getBoundingClientRect().right<=innerWidth}})()`);
  await p.ev(`startStudy([byId[${JSON.stringify(id)}]])`); const gora = () => p.ev(`Math.round(document.querySelector("#studyBody .mb").getBoundingClientRect().top+$("study").scrollTop)`), g0 = await gora(), v0 = await pv();
  w.ok("puste pole: bez podglądu, na telefonie miejsce na niego", p.dotyk ? v0.widac && v0.txt.includes("Tu zobaczysz") : !v0.widac, v0);
  for (const v of ["1", "1/", "1/2", "1/2√3; x=-3"]) await pisz("#sIn", v);
  await p.az(`$("pv").querySelectorAll("mjx-container").length===2&&$("pv").children.length===1`); const v1 = await pv();
  w.ok("szybkie pisanie: podgląd ostatniego zapisu, wzory złożone", v1.widac && v1.wzory === 2 && v1.ile === 1 && !v1.txt.includes("$") && v1.szer, v1);
  if (p.dotyk) {
    const g = [g0, await gora()]; for (const [v, t] of [["-3,3", "jedna liczba"], ["-0,5,1", "Nie wiem"], ["√(2", "nawiasy"], ["x=-1234/5678√3; x=1234/5678√3; x=98765/4321", "oraz"]]) { await pisz("#sIn", v); await p.az(`$("pv").textContent.includes(${JSON.stringify(t)})&&$("pv").children.length===1`); g.push(await gora()); }
    w.ok("telefon: podgląd nie przesuwa przycisków, długi wzór się mieści", Math.max(...g) - Math.min(...g) <= 1 && (await pv()).szer && await p.ev("$('study').scrollWidth<=innerWidth"), g);
  }
  await pisz("#sIn", "√(2"); await p.az(`$("pv").textContent.includes("nawiasy")`); w.ok("brak nawiasu: podpowiedź", (await pv()).txt.includes("Sprawdź nawiasy"));
  await pisz("#sIn", "-3,3"); await p.az(`$("pv").textContent.includes("jedna liczba")`); w.ok("sam przecinek: uwaga o średniku", (await pv()).txt.includes("średnikiem"), await pv());
  await pisz("#sIn", ""); await p.klik('[data-ins="4"]'); await p.az(`$("pv").querySelector("mjx-container")`); w.ok("przycisk matematyczny odświeża podgląd", (await pv()).wzory === 1, await pv());
  await pisz("#sIn", "34,71"); await p.klik("#sCheck"); await new Promise(r => setTimeout(r, 400)); w.ok("po sprawdzeniu podgląd znika", !(await pv()).widac); await p.ev("closeStudy()");
  await p.ev(`startStudy([TASKS.find(t=>{const b=blankParts(t);return b&&!b.letters})])`); await pisz('.blk[data-b="1"]', "3/4"); await p.az(`$("pv").querySelector("mjx-container")`);
  w.ok("luki: podgląd mówi, którego miejsca dotyczy", (await pv()).txt.includes("Miejsce 2"), await pv());
  if (p.dotyk) w.ok("telefon: podgląd jest tuż pod linią z luką", await p.ev(`document.querySelector('.blk[data-b="1"]').closest(".ln").nextElementSibling===$("pv")`)); await p.ev("closeStudy()");

  /* arkusz: dopisek zamiast punktów, punkty można ustawić */
  await p.ev(`(()=>{const t=byId[${JSON.stringify(id)}];startExam(SHEET_LIST.find(s=>s.sheet===t.sheet&&s.level===t.level).k);X.ans[t.id]="34,71";X.i=X.ids.indexOf(t.id);renderExam()})()`);
  await p.az(`$("pv").querySelector("mjx-container")`); w.ok("arkusz: podgląd zapisanej odpowiedzi", (await pv()).wzory === 1, await pv()); await p.ev("finishExam()");
  const k = () => p.ev(`(()=>{const c=document.querySelector('.xr[data-xr="'+${JSON.stringify(id)}+'"]');return{znak:c.querySelector(".src").textContent,dopisek:!!c.querySelector(".nrt"),pkt:X.pts[${JSON.stringify(id)}]}})()`), k1 = await k();
  w.ok("arkusz: dopisek „przybliżenie”, 0 pkt", k1.znak === "przybliżenie" && k1.dopisek && k1.pkt === 0, k1);
  await p.ev(`setExamPts(${JSON.stringify(id)},byId[${JSON.stringify(id)}].points)`); w.ok("arkusz: po ustawieniu punktów „dobrze”", (await k()).znak === "dobrze");
  w.ok("strona nie wystaje poza ekran", await p.ev("document.documentElement.scrollWidth<=innerWidth+1"));
}
