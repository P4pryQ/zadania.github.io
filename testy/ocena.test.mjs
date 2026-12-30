/* Wynik arkusza w trakcie oceny AI: kółko zamiast zaniżonej sumy, błąd, brak zgody, zamknięcie przed końcem. Serwer AI jest udawany. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  await p.ev(`(()=>{const f=fetch;window.fetch=(u,o)=>{u=String(u);if(u.endsWith("/limity"))return Promise.resolve(new Response('{"dostepna":true}'));if(!u.endsWith("/ocen"))return f(u,o);
    const l=JSON.parse(o.body).items;window.ile=l.length;return new Promise((ok,zle)=>{window.oddaj=()=>ok(new Response(JSON.stringify({oceny:l.map(x=>({id:x.id,punkty:x.points,status:"pelne",blad:"",wyjasnienie:"Dobrze",dalej:""}))})));window.padnij=()=>zle(new TypeError("siec"))})};
    window.arkusz=()=>{window.oddaj=window.padnij=null;startExam(SHEET_LIST.find(x=>x.level==="podstawowy"&&x.sheet.startsWith("Maj 2024")).k);let n=0;X.work={};X.ids.forEach(id=>{const t=byId[id];if(t.type==="abcd")X.ans[id]=t.answer.trim();else if(t.type==="open"&&!blankParts(t)&&n<3){n++;X.ans[id]="-98765";X.work[id]="moje obliczenia"}});finishExam(false)}})();store.set(AI_OK_KEY,String(AI_OK_VER));1`);
  const stan = () => p.ev(`({tot:$("xTot")?$("xTot").textContent:null,kolo:document.querySelectorAll("#xScore .krec").length,tekst:$("xScore").innerText,pasek:$("xAiSt").innerText,wait:document.querySelectorAll(".xr.wait").length,src:[...document.querySelectorAll(".xr.wait .src")].map(x=>x.textContent).join(),sel:[...document.querySelectorAll(".xr.wait select")].every(x=>x.disabled),rev:$("xRev").disabled,suma:examTotals(),karty:document.querySelectorAll(".xr").length,szer:$("study").scrollWidth<=$("study").clientWidth+1})`);
  await p.ev("arkusz();1"); await p.az("!!window.oddaj", 15000);
  let s = await stan(); const przed = s.suma[0];
  w.ok("w trakcie oceny: kółko i adnotacja, bez wyniku", s.kolo === 1 && s.tot === null && !s.tekst.includes("%") && s.tekst.includes("AI ocenia jeszcze 3 zadania") && s.pasek === "" && s.szer, s);
  w.ok("oceniane karty oznaczone, reszta strony normalna", s.wait === 3 && s.src === "AI ocenia…,AI ocenia…,AI ocenia…" && s.sel && s.rev && s.karty > 20, s);
  const pewne = s.tekst.match(/(\d+) \/ (\d+) pkt/); w.ok("punkty za pozostałe zadania", pewne && +pewne[1] === przed && +pewne[2] < s.suma[1], s.tekst);
  await p.ev(`(()=>{const c=document.querySelector(".xr.bad select");c.value="1";c.dispatchEvent(new Event("change",{bubbles:true}))})();1`); s = await stan(); w.ok("ręczna zmiana punktów w trakcie nie odsłania wyniku", s.kolo === 1 && s.tot === null && s.tekst.includes(`${przed + 1} / `), s);
  await p.ev("oddaj();1"); await p.az("!aiBusy"); s = await stan();
  w.ok("po ocenie od razu końcowy wynik", s.kolo === 0 && s.wait === 0 && !s.rev && s.suma[0] > przed + 1 && s.tot.startsWith(s.suma[0] + " / ") && s.pasek === "" && await p.ev(`document.querySelectorAll(".aiw .aib").length===3&&![...document.querySelectorAll(".xr select")].some(x=>x.disabled)`), s);
  await p.klik("#xClose"); await p.ev("arkusz();1"); await p.az("!!window.padnij", 15000); await p.ev("padnij();1"); await p.az("!aiBusy"); s = await stan();
  w.ok("błąd: zwykły wynik z dopiskiem i ponowieniem", s.kolo === 0 && s.wait === 0 && s.tot.startsWith(przed + " / ") && /zaniżony.*3 zadań/.test(s.pasek) && s.pasek.includes("Spróbuj ponownie") && s.szer, s);
  await p.ev("oddaj=null;1"); await p.klik("#xAiGo"); await p.az("!!window.oddaj", 15000); w.ok("ponowienie: znowu kółko", (await stan()).kolo === 1);
  await p.klik("#xClose"); await p.ev("renderHistory();1");
  w.ok("historia w trakcie oceny: kółko zamiast procentów", await p.ev(`(()=>{const r=[...document.querySelectorAll(".hrow")];return r.length===2&&r.filter(x=>x.querySelector(".krec")&&!x.querySelector(".hpct")).length===1})()`));
  await p.ev("oddaj();1"); await p.az("!aiBusy");
  const h = await p.ev(`({kol:document.querySelectorAll(".krec").length,pct:[...document.querySelectorAll(".hpct")].map(x=>x.textContent),hist:loadHist().map(x=>Object.keys(x.ai||{}).length+":"+examPct(x).p)})`);
  w.ok("zamknięcie w trakcie nie gubi punktów AI", h.kol === 0 && h.pct.length === 2 && h.hist.every(x => x.startsWith("3:") && +x.slice(2) > przed), h);
  await p.ev(`store.del(AI_OK_KEY);arkusz();1`); s = await stan();
  w.ok("bez zgody na AI: wynik od razu, z dopiskiem", s.kolo === 0 && s.tot.startsWith(przed + " / ") && s.pasek.includes("zaniżony") && s.pasek.includes("Oceń z AI") && !await p.ev("!!window.oddaj"), s);
}
