/* Trudność arkusza: skala, miejsce w arkuszu, przeliczony wynik i tabela w historii. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  const s = await p.ev(`(()=>{const o={};for(const lv of ["podstawowy","rozszerzony"]){const l=SHEET_LIST.filter(x=>x.level===lv),d=l.map(sheetDiff),n=l.filter(isF23).map(sheetDiff);o[lv]={brak:d.filter(x=>x===null).length,min:Math.min(...d),max:Math.max(...d),sr:n.reduce((a,b)=>a+b,0)/n.length}}return{...o,bez:TASKS.filter(t=>!t.lz).length}})()`);
  w.ok("każdy arkusz i zadanie ma trudność, średnia nowej formuły to 50", !s.bez && ["podstawowy", "rozszerzony"].every(k => !s[k].brak && Math.abs(s[k].sr - 50) < 1 && s[k].min > 20 && s[k].max < 80 && s[k].max - s[k].min > 8), s);
  w.ok("przeliczanie: 0 i 100% bez zmian, trudniejszy podnosi, łatwiejszy obniża", await p.ev(`adjPct(0,70)===0&&adjPct(1,30)===100&&adjPct(.6,50)===60&&adjPct(.6,70)===69&&adjPct(.6,30)===50`));
  await p.ev(`goExam.click();1`); w.ok("okno wyboru arkusza bez trudności", !await p.ev(`goBg.innerText.includes("Trudność arkusza")`)); await p.klawisz("Escape");
  await p.ev(`startExam(SHEET_LIST.find(x=>x.level==="podstawowy"&&isF23(x)).k);1`);
  w.ok("odnośnik przy pierwszym zadaniu, zwinięty", await p.ev(`(()=>{const d=document.querySelector("#studyBody .trd");return!!d&&!d.open&&/^Trudność arkusza: \\d+\\/100$/.test(d.firstChild.textContent)})()`));
  await p.klik(".trd summary"); w.ok("po kliknięciu wyjaśnienie", await p.ev(`document.querySelector(".trd").open&&document.querySelector(".trd").innerText.includes("Jak ją liczymy")&&document.querySelector(".trd").innerText.includes("Błąd pomiaru")`));
  await p.klik("#xNext"); w.ok("przy drugim zadaniu go nie ma", await p.ev(`X.i===1&&!document.querySelector(".trd")`));
  await p.ev(`X.ids.forEach((id,i)=>{const t=byId[id];if(t.type==="abcd")X.ans[id]=t.answer.trim()});finishExam(false);1`);
  const r = await p.ev(`(()=>{const[a,m]=examTotals(),d=sheetDiff(sheetOf(X));return{t:xAdj.textContent,d,v:adjPct(a/m,d)}})()`); w.ok("wynik przeliczony pod zwykłym", r.t.includes(`(${r.d}/100): ok. ${r.v}%`), r);
  await p.ev(`(()=>{const id=X.ids.find(i=>!X.pts[i]);setExamPts(id,byId[id].points)})();1`); w.ok("zmienia się po zmianie punktów", await p.ev(`(()=>{const[a,m]=examTotals();return xAdj.textContent.endsWith(" "+adjPct(a/m,sheetDiff(sheetOf(X)))+"%")})()`));
  await p.klik("#xClose"); await p.ev(`startExam("rozszerzony|losowy",randomSheet("rozszerzony"));1`);
  w.ok("losowy arkusz: „szacunkowo”", await p.ev(`document.querySelector(".trd summary").textContent.includes("szacunkowo")`)); await p.ev("finishExam(false);1");
  await p.ev("renderHistory();1");
  const h = await p.ev(`(()=>{const c=document.querySelector(".hdc"),t=[...c.querySelectorAll("table")];return{n:t.length,kol:t[0].querySelectorAll("th[scope=col]").length,w:t.map(x=>x.querySelectorAll("tbody tr").length),zwykla:document.querySelectorAll(".hrow").length,szer:document.querySelector(".hdt").scrollWidth<=document.querySelector(".hdt").clientWidth+1}})()`);
  w.ok("historia: osobna tabela dla każdego poziomu, mieści się na ekranie, zwykła lista zostaje", h.n === 2 && h.kol === 4 && h.w.join() === "1,1" && h.zwykla === 2 && h.szer, h);
}
