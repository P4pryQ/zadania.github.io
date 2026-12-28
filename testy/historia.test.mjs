/* Historia arkuszy: ręczne dodanie, poprawienie i usunięcie wyniku. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  await p.ev(`window.confirm=()=>true;window.wpisz=o=>{for(const k in o){const e=$(k);e.value=o[k];e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))}};renderHistory();1`);
  w.ok("pusta historia ma przycisk dodawania", await p.ev(`!$("hAdd").hidden&&!$("hmF")`));
  await p.klik("#hAdd"); w.ok("formularz: dzisiejsza data, 50 pkt, mieści się na ekranie", await p.ev(`hmD.value===dayISO(Date.now())&&hmM.value==="50"&&study.scrollWidth<=study.clientWidth+1&&$("hAdd").hidden`));
  const zle = []; for (const o of [`{hmN:" ",hmP:"30"}`, `{hmN:"A",hmP:""}`, `{hmN:"A",hmP:"51"}`, `{hmP:"-1"}`, `{hmP:"30.5"}`, `{hmP:"30",hmM:"0"}`, `{hmP:"30",hmM:"50",hmD:""}`, `{hmD:dayISO(Date.now()+864e5*2)}`]) { await p.ev(`wpisz(${o});1`); await p.klik("#hmF .pri"); zle.push(await p.ev(`!!hmE.textContent&&!loadHist().length`)); }
  w.ok("błędne dane nie zapisują się i jest komunikat", zle.every(Boolean), zle);
  await p.ev(`wpisz({hmN:"Próbna <b>szkoła</b>",hmP:"34",hmM:"50",hmD:"2025-03-10"});hmN.focus();1`); await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await p.az(`!$("hmF")`, 3000);
  const a = await p.ev(`document.querySelector(".hrow").innerText`);
  w.ok("własna nazwa: wpis z datą i wynikiem, bez zadań, bez tabeli trudności", a.includes("Próbna <b>szkoła</b>") && a.includes("10.03.2025") && a.includes("68%") && a.includes("34 / 50") && a.includes("dodany ręcznie") && !a.includes("Zobacz zadania") && !await p.ev(`!!document.querySelector(".hdc")`), a);
  await p.klik("#hAdd"); const m = await p.ev(`(()=>{const s=SHEET_LIST.find(s=>s.level==="podstawowy"&&sheetPts(s)!==50);wpisz({hmL:"podstawowy",hmN:s.sheet});const v=+hmM.value;wpisz({hmP:"70",hmM:"100",hmD:"2025-01-05"});return[v,sheetPts(s),document.querySelectorAll("#hmS option").length]})()`); await p.klik("#hmF .pri");
  w.ok("arkusz ze strony: maksimum się uzupełnia, można wpisać procent, jest trudność", m[0] === m[1] && m[2] > 5 && await p.ev(`document.querySelectorAll(".hdc tbody tr").length===1&&document.querySelector(".hdc").innerText.includes("70%")`), m);
  w.ok("kolejność według daty arkusza, oba w trendzie", await p.ev(`document.querySelector(".hrow").innerText.includes("Próbna")&&document.querySelectorAll(".hch .tdt").length===2&&document.querySelector(".hch .tv").textContent==="68%"`));
  await p.ev(`document.querySelector(".hrow [data-hed]").click();1`); const e = await p.ev(`[hmN.value,hmP.value,hmM.value,hmD.value]`); await p.ev(`wpisz({hmL:"rozszerzony",hmP:"40"});1`); await p.klik("#hmF .pri");
  w.ok("poprawianie zmienia ten sam wpis", e.join("|") === "Próbna <b>szkoła</b>|34|50|2025-03-10" && await p.ev(`loadHist().length===2&&document.querySelector(".hrow").innerText.includes("80%")&&document.querySelectorAll(".hch").length===2`), e);
  w.ok("synchronizacja zachowuje wpis, a uszkodzony pomija", await p.ev(`(()=>{const h=loadHist()[0],c=syncCleanExam(JSON.parse(JSON.stringify(h)));const z={...c,hid:5,pts:{p:9,m:0}};syncApply([{k:"h:"+h.hid,v:h},{k:"h:5",v:z}]);const n=loadHist().find(x=>x.hid===h.hid);return loadHist().length===2&&n.ans.nazwa===h.ans.nazwa&&n.pts.p===h.pts.p&&n.end===h.end})()`));
  await p.klik("#hAdd"); await p.ev(`wpisz({hmN:"w trakcie"});syncApply([{k:"h:5",v:null}]);1`); w.ok("synchronizacja nie kasuje otwartego formularza", await p.ev(`!!$("hmF")&&hmN.value==="w trakcie"`)); await p.klik("#hmX");
  await p.ev(`document.querySelector(".hrow [data-hdel]").click();1`); w.ok("usuwanie", await p.ev(`loadHist().length===1&&document.querySelectorAll(".hrow").length===1`));
  await p.ev(`location.reload();1`).catch(() => 0); await p.az(`document.readyState==="complete"&&typeof loadHist==="function"&&loadHist().length===1`, 20000); w.ok("wpis zostaje po odświeżeniu strony", true);
}
