/* Odświeżenie strony w trybie nauki i w arkuszu: wraca to samo miejsce, a wyniki nie zapisują się drugi raz. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  const odswiez = async () => { await p.ev("window.stara=1;setTimeout(()=>location.reload(),0);1");
    if (!await p.az(`!window.stara&&document.readyState==="complete"&&typeof TASKS!=="undefined"&&!!(window.MathJax&&MathJax.typesetPromise)`, 25000)) throw new Error("Strona nie wróciła po odświeżeniu"); };
  const stan = () => p.ev(`({widoczne:!study.hidden,i:S&&S.i,n:S&&S.list.length,ids:S&&S.list.map(t=>t.id).join(),spr:S&&S.answered,res:S&&S.res.map(r=>r.t.id+r.ok).join(),wyniki:JSON.stringify(results),fb:document.querySelector("#sFb .fb")?.className||"",dalej:!!document.querySelector("#sNext")})`);
  const rowne = (a, b) => a.widoczne && b.widoczne && JSON.stringify(a) === JSON.stringify(b);
  /* zadania: ABCD, P/F, otwarte z wynikiem, luki, dowód */
  await p.ev(`startStudy([TASKS.find(t=>t.type==="abcd"),TASKS.find(t=>t.type==="pf"),TASKS.find(t=>t.type==="open"&&!blankParts(t)),TASKS.find(t=>t.type==="open"&&blankParts(t)&&!blankParts(t).letters),TASKS.find(t=>t.type==="proof")])`);
  await odswiez(); let s = await stan(); w.ok("nauka zostaje otwarta na niesprawdzonym zadaniu", s.widoczne && s.i === 0 && s.n === 5 && !s.spr, s);
  await p.klik('[data-opt="A"]'); let a = await stan(); await odswiez(); s = await stan(); w.ok("ABCD: sprawdzona odpowiedź wraca, wynik bez zmian", a.spr && rowne(a, s), [a, s]);
  await p.klik("#sNext"); await p.ev(`document.querySelectorAll("#studyBody [data-pf]").forEach(g=>g.querySelector('[data-v="F"]').click())`);
  await odswiez(); w.ok("P/F: zaznaczenia wracają", await p.ev(`pfPicked().every(x=>x==="F")&&pfPicked().length>1&&!S.answered`));
  await p.klik("#sCheck"); a = await stan(); await odswiez(); s = await stan(); w.ok("P/F: sprawdzone wraca", a.spr && rowne(a, s), [a, s]);
  await p.klik("#sNext"); await p.ev(`sIn.value="zły <wynik>";sWork.value="linia 1\\nlinia 2";1`);
  await odswiez(); w.ok("otwarte: wpisana treść wraca", await p.ev(`sIn.value==="zły <wynik>"&&sWork.value==="linia 1\\nlinia 2"&&!S.answered`));
  await p.klik("#sCheck"); a = await stan(); await odswiez(); s = await stan(); w.ok("otwarte: sprawdzone wraca, dalej można ocenić z AI", rowne(a, s) && await p.ev(`!!document.querySelector("#sAi")&&sWork.value.startsWith("linia 1")`), [a, s]);
  await p.ev(`aiStudyShow({id:"x",status:"bledne",punkty:0,blad:"linia 1",wyjasnienie:"Ocena testowa",dalej:""})`);
  await odswiez(); w.ok("ocena AI wraca bez ponownego wysyłania", await p.ev(`document.querySelector("#sFb .aiw")?.textContent.includes("Ocena testowa")&&sWork.disabled`));
  await p.klik("#sOverride"); a = await stan(); await odswiez(); s = await stan(); w.ok("„inny zapis – zaliczam” zostaje", a.fb === "fb good" && rowne(a, s) && !await p.ev(`!!document.querySelector("#sOverride")`), [a, s]);
  await p.klik("#sNext"); await p.ev(`document.querySelector("#studyBody .blk").value="7";1`); await odswiez(); w.ok("luki: wpisana wartość wraca", await p.ev(`document.querySelector("#studyBody .blk").value==="7"`));
  await p.klik("#sSkip"); a = await stan(); await odswiez(); s = await stan(); w.ok("„Nie wiem” wraca", a.spr && rowne(a, s), [a, s]);
  await p.klik("#sNext"); await p.klik('[data-self="1"]'); a = await stan(); await odswiez(); s = await stan(); w.ok("dowód: samoocena wraca", a.spr && rowne(a, s), [a, s]);
  await p.klik("#sNext"); await odswiez(); s = await stan(); w.ok("podsumowanie zostaje", s.i === 5 && await p.ev(`!!document.querySelector("#sAgain")`), s);
  await p.klik("#sExit"); await odswiez(); w.ok("zakończona nauka się nie otwiera", await p.ev("study.hidden"));

  /* arkusz: odpowiedzi, numer zadania, czas płynie bez pytania; pauza; „Przerwij”; wynik; historia */
  await p.ev(`startExam(SHEET_LIST.find(x=>x.level==="podstawowy"&&isF23(x)).k)`); await p.klik('[data-xj="2"]');
  await p.ev(`(()=>{X.i=X.ids.findIndex(id=>byId[id].type==="open"&&!blankParts(byId[id]));renderExam();xIn.value="12";xIn.dispatchEvent(new Event("input",{bubbles:true}));window.start0=X.start;return 1})()`);
  const xs = () => p.ev(`({widoczne:!study.hidden,i:X&&X.i,start:X&&X.start,pole:document.querySelector("#xIn")?.value,pyta:!!document.querySelector("#xAwayBack"),pauza:!!(X&&X.paused),czas:!!xTimer})`);
  const x1 = await xs(); await odswiez(); const x2 = await xs(); w.ok("arkusz wraca na to samo zadanie z odpowiedzią i czasem, bez pytania", rowne(x1, x2) && x2.pole === "12" && !x2.pyta && x2.czas, [x1, x2]);
  await p.klik("#xPause"); await odswiez(); const x3 = await xs(); w.ok("pauza zostaje", x3.widoczne && x3.pauza && !x3.czas, x3); await p.klik("#xPause2");
  await p.klik("#xExit"); await odswiez(); w.ok("przerwany arkusz czeka pod „Wznów”", await p.ev("study.hidden&&!goRes.hidden"));
  await p.klik("#goRes"); await p.ev("finishExam(false)"); await odswiez(); w.ok("wynik arkusza zostaje otwarty", await p.ev(`!study.hidden&&!!document.querySelector("#xTot")&&loadHist().length===1`));
  await p.klik("#xClose"); await p.ev("renderHistory()"); await odswiez(); w.ok("historia zostaje otwarta", await p.ev(`!study.hidden&&HV&&!!document.querySelector("[data-hopen]")`));
  await p.klik("[data-hopen]"); await odswiez(); w.ok("wynik otwarty z historii zostaje", await p.ev(`!study.hidden&&!!X&&X.hist&&!!document.querySelector("#xTot")`));
}
