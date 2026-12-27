/* Zadania prywatne (plik wczytany przez użytkownika): widać je tylko po wczytaniu, a treść wychodzi z przeglądarki tylko do oceny AI. Zadania poniżej są zmyślone. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  const z = (nr, type, answer) => ({ id: "pryw-test-" + nr, level: "rozszerzony", sheet: "Grudzień 2025 (test prywatny)", number: String(nr), page: 1, points: 2, section: "Ciągi", topic: "Ciąg arytmetyczny", difficulty: "łatwe", type, question: "Zmyślone zadanie " + nr + ": $1+1$", answer, solution: "Rozwiązanie zmyślone $1+1=2$", skills: ["suma ciągu arytmetycznego"] });
  const plik = JSON.stringify({ zadania: [z(1, "open", "$2$"), z(2, "proof", "")] });
  const gotowe = () => p.az(`!window.stara&&document.readyState==="complete"&&typeof TASKS!=="undefined"&&!!(window.MathJax&&MathJax.typesetPromise)`, 25000);
  const wczytaj = t => p.ev(`(()=>{const d=new DataTransfer();d.items.add(new File([${JSON.stringify(t)}],"p.json"));pwF.files=d.files;pwF.dispatchEvent(new Event("change"));return 1})()`);
  const ile = await p.ev("TASKS.length");
  w.ok("bez pliku: żadnych prywatnych zadań ani wzmianki o nich", await p.ev(`!TASKS.some(t=>t.pryw)&&!document.querySelector("#pwBg")&&!document.body.innerText.toLowerCase().includes("prywatne zadania")`));
  await p.ev(`location.hash="#prywatne";1`); w.ok("#prywatne otwiera okno", await p.az(`!!document.querySelector("#pwBg")`));
  await wczytaj('{"zadania":[{"id":"zle"}]}'); w.ok("zły plik jest odrzucony", await p.az(`pwSt.className.includes("er")`) && await p.ev("localStorage.getItem(PRYW_KEY)===null"));
  await p.klawisz("Escape"); w.ok("Escape zamyka okno i czyści adres", await p.ev(`!document.querySelector("#pwBg")&&!location.hash`));
  await p.ev(`q.value="#prywatne";q.dispatchEvent(new Event("input",{bubbles:true}));1`); w.ok("okno otwiera też wyszukiwarka", await p.az(`!!document.querySelector("#pwBg")`));
  await p.ev("window.stara=1"); await wczytaj(plik); await gotowe();
  w.ok("po wczytaniu zadania są w bazie i mają swój arkusz", await p.ev(`TASKS.length===${ile + 2}&&SHEET_LIST.some(s=>s.sheet.includes("test prywatny")&&s.items.size===2)&&!location.hash`));
  await p.ev(`window.wys=[];const f0=fetch;window.fetch=(u,o)=>{wys.push(String(u)+(o&&o.body||""));return f0(u,o)};store.set(AI_OK_KEY,String(AI_OK_VER));1`);
  await p.ev(`F={...DEFAULT_FILTERS,only:"pryw-test-1"};applyFilters();enableEdit&&enableEdit();loadSolutions()`);
  const k = await p.ev(`(()=>{const c=document.querySelector('[data-id="pryw-test-1"]');return{opis:c.textContent.includes("Zadanie prywatne"),guziki:!!c.querySelector("[data-report],[data-edit]"),rozw:byId["pryw-test-1"].solution,edytor:EDIT_ALL.some(t=>t.pryw)}})()`);
  w.ok("karta: opis, rozwiązanie, bez zgłaszania; edytor nie widzi zadania", k.opis && !k.guziki && k.rozw.includes("zmyślone") && !k.edytor, k);
  await p.ev(`openReport("pryw-test-1");1`); w.ok("zgłaszanie zablokowane", await p.ev("rpBg.hidden"));
  await p.ev(`startStudy([byId["pryw-test-1"],byId["pryw-test-2"]]);sIn.value="7";sWork.value="abc";1`); await p.klik("#sCheck");
  w.ok("nauka: zła odpowiedź z przyciskiem oceny AI", await p.ev(`S.answered&&!!document.querySelector("#sAi")`)); await p.klik("#sNext");
  w.ok("dowód: ocena AI i samoocena", await p.ev(`!!document.querySelector("[data-self]")&&!!document.querySelector("#sAi")`)); await p.ev("closeStudy()");
  w.ok("arkusz jest w oknie „Rozwiąż arkusz”", await p.ev(`(()=>{goExam.click();go.level="rozszerzony";go.rand=false;goRender();return[...goSh.options].some(x=>x.textContent.includes("test prywatny"))})()`)); await p.klawisz("Escape");
  w.ok("do tej pory nic nie zostało wysłane", await p.ev(`!wys.some(x=>/zmyślone/i.test(x))`), await p.ev("wys"));
  await p.ev(`store.del(AI_OK_KEY);startExam(SHEET_LIST.find(s=>s.sheet.includes("test prywatny")).k);X.ans["pryw-test-1"]="7";X.work={"pryw-test-1":"abc"};X.ans["pryw-test-2"]="dowód";finishExam(false);1`);
  w.ok("arkusz: oba zadania do oceny AI, ale bez akceptacji zasad nic nie wychodzi", await p.ev(`X.done&&aiExamItems().length===2&&!!document.querySelector("#xAiGo")&&!wys.some(x=>/zmyślone/i.test(x))`));
  const o = await p.ev(`(async()=>{const f1=fetch;let b;window.fetch=async(u,o)=>{if(!String(u).endsWith("/ocen"))return f1(u,o);b=JSON.parse(o.body);return new Response(JSON.stringify({oceny:b.items.map(x=>({id:x.id,punkty:1,status:"bledne",blad:"",wyjasnienie:"Ocena testowa",dalej:""}))}))};
    store.set(AI_OK_KEY,String(AI_OK_VER));await aiExam(true);return{n:b.items.length,rozw:b.items.every(x=>x.solution.includes("zmyślone")),pkt:examTotals()[0],widac:document.querySelectorAll(".aiw .aib").length}})()`);
  w.ok("arkusz: AI dostaje rozwiązanie wzorcowe, a jej punkty trafiają do wyniku", o.n === 2 && o.rozw && o.pkt === 2 && o.widac === 2, o);
  await p.ev(`closeStudy();openPryw();window.stara=1`); await p.klik("#pwDel"); await gotowe();
  w.ok("usunięcie przywraca zwykłą stronę", await p.ev(`TASKS.length===${ile}&&localStorage.getItem(PRYW_KEY)===null`));
}
