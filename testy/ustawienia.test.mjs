/* Okno „Ustawienia”: zapis, automatyczne „Zrobione”, powtórka, przybliżenia, czas arkusza, ocena AI, wygląd. */
export const ekrany = ["komputer", "telefon", "maly"];
export default async function ({ w, p, strona }) {
  const ust = (k, v) => p.ev(`saveSet(${JSON.stringify(k)},${JSON.stringify(v)})`), stan = () => p.ev("({...SET})");
  for (const f of [100, 125]) { const g = await p.ev(`(()=>{saveSet("font",${f});const a=$("goSet").getBoundingClientRect(),b=document.querySelector(".wzory").getBoundingClientRect(),h=document.querySelector("h1").getBoundingClientRect();saveSet("font",100);return{lewo:a.left,odstep:b.left-a.right,tytul:h.top-a.bottom,wys:a.height}})()`);
    w.ok(`przycisk „Ustawienia” jest z lewej, duży i niczego nie zasłania (tekst ${f}%)`, g.lewo <= 20 && g.odstep >= 4 && g.tytul >= 0 && g.wys >= 44, g); }
  await p.klik("#goSet"); const o = await p.ev(`(()=>{const m=$("seBg").firstElementChild,r=m.getBoundingClientRect();return{otwarte:!$("seBg").hidden,mieści:r.right<=innerWidth&&r.bottom<=innerHeight&&m.scrollWidth<=m.clientWidth,wiersze:document.querySelectorAll("#seBody .ser").length,domyslne:$("seDef").disabled}})()`);
  w.ok("okno się otwiera i mieści na ekranie", o.otwarte && o["mieści"] && o.wiersze === 20 && o.domyslne, o);
  w.ok("przyciski na dole okna są w jednym wierszu tekstu", await p.ev(`["seClose","seDef"].every(i=>$(i).getBoundingClientRect().height<=50)&&Math.abs($("seClose").getBoundingClientRect().top-$("seDef").getBoundingClientRect().top)<3`));
  const sy = await p.ev(`(()=>{const e=$("seSy"),r=e.getBoundingClientRect();return{pierwsza:e.previousElementSibling.id==="seT",widac:r.top>=0&&r.bottom<innerHeight,stary:document.querySelectorAll(".syb").length,txt:$("syGo").textContent}})()`);
  w.ok("synchronizacja jest pierwsza i widoczna", sy.pierwsza && sy.widac && sy.stary === 1 && sy.txt === "Włącz", sy);
  await p.klik("#syGo"); const nad = await p.ev(`(()=>{const r=$("syClose").getBoundingClientRect();return!$("syBg").hidden&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===$("syClose")})()`); await p.klawisz("Escape");
  w.ok("okno synchronizacji otwiera się nad ustawieniami, Escape wraca do ustawień", nad && await p.ev(`$("syBg").hidden&&!$("seBg").hidden&&document.activeElement.id==="syGo"`));
  const er = await p.ev(`(()=>{const e=syncErr;store.set(SYNC_KEY,JSON.stringify({code:syncNewCode()}));syncErr="Brak połączenia.";syncButton();const r=[$("goSet").textContent,$("seSyS").textContent,$("seSy").className];store.del(SYNC_KEY);syncErr=e;syncButton();return r})()`);
  w.ok("błąd synchronizacji widać na przycisku i w ustawieniach", er[0].endsWith("!") && er[1] === "Brak połączenia." && er[2].includes("er"), er);
  w.ok("sekcje są zwinięte oprócz pierwszej", await p.ev(`[...document.querySelectorAll("#seBody details")].map(d=>+d.open).join("")==="100000000".slice(0,document.querySelectorAll("#seBody details").length)`));
  await p.ev(`document.querySelectorAll("#seBody details").forEach(d=>{d.open=true});1`); await new Promise(r => setTimeout(r, 200));
  await p.klik('[data-set="doneS"]'); await p.klik('[data-set="empty"]'); await p.klik("#se-min button:nth-child(2)"); await p.klik("#se-theme button:nth-child(3)"); await p.klik("#se-font button:nth-child(3)");
  const s1 = await stan(); w.ok("kliknięcia zmieniają ustawienia", s1.doneS && !s1.empty && s1.min === 210 && s1.theme === "dark" && s1.font === 125, s1);
  await p.klawisz("Escape"); w.ok("Escape zamyka, fokus wraca", await p.ev(`$("seBg").hidden&&document.activeElement.id==="goSet"`));
  await p.cdp("Page.reload"); await new Promise(r => setTimeout(r, 800)); await p.az(`typeof SET!=="undefined"&&document.querySelector("#list .card")`);
  const s2 = await stan(), wy = await p.ev(`({tlo:getComputedStyle(document.body).backgroundColor,tekst:parseFloat(getComputedStyle(document.querySelector("#list .d")).fontSize),szer:document.documentElement.scrollWidth<=innerWidth+1})`);
  w.ok("zostają po odświeżeniu", JSON.stringify(s1) === JSON.stringify(s2), s2); w.ok("ciemny motyw i większy tekst działają, strona się mieści", wy.tlo === "rgb(23, 23, 22)" && wy.tekst >= 19 && wy.szer, wy);
  w.ok("ciemny motyw: napisy na przyciskach są czytelne", await p.ev(`[...document.querySelectorAll("button")].filter(b=>b.getClientRects().length&&b.textContent.trim()).every(b=>{const q=getComputedStyle(b),j=c=>{const[r,g,l,a]=c.match(/[\\d.]+/g).map(Number);return a===0?.1:(r*.3+g*.6+l*.1)/255};return Math.abs(j(q.color)-j(q.backgroundColor))>.25})`));
  await p.klik("#goSet"); await p.klik("#seDef"); w.ok("„Przywróć domyślne”", await p.ev("Object.keys(SET_DEF).every(k=>SET[k]===SET_DEF[k])&&!document.documentElement.dataset.theme&&!document.documentElement.style.fontSize")); await p.klik("#seClose");
  w.ok("uszkodzony zapis daje domyślne", await p.ev(`JSON.stringify(readSet('{"min":5,"doneS":"tak","theme":1}'))===JSON.stringify(SET_DEF)&&JSON.stringify(readSet("x"))===JSON.stringify(SET_DEF)`));

  /* nauka */
  const ab = await p.ev(`(()=>{const l=filtered.filter(t=>t.type==="abcd").slice(0,3);return l.map(t=>[t.id,t.answer.trim()])})()`), zle = a => a === "A" ? "B" : "A";
  const odp = async (i, k) => { await p.ev(`startStudy([byId[${JSON.stringify(ab[i][0])}]])`); await p.klik(`[data-opt="${k}"]`); }, zrob = i => p.ev(`isDone(${JSON.stringify(ab[i][0])})`);
  await odp(0, ab[0][1]); w.ok("domyślnie dobra odpowiedź nie oznacza jako zrobione", !await zrob(0)); await p.ev("closeStudy()");
  await ust("doneS", true); await odp(1, ab[1][1]); await p.klik("#sNext"); const pod = await p.ev(`[$("sMark").disabled,$("sMark").textContent]`); await p.ev("closeStudy()");
  w.ok("po włączeniu dobra odpowiedź trafia do zrobionych, widać to na liście", await zrob(1) && pod[0] && await p.ev(`document.querySelector('#list .card[data-id="${ab[1][0]}"] .chk input')?.checked!==false`), pod);
  await odp(2, zle(ab[2][1])); w.ok("zła odpowiedź nie", !await zrob(2)); await p.ev("closeStudy()");
  await p.klik("#goSet"); await p.klik("#seOld"); w.ok("„Oznacz teraz” uzupełnia wcześniejsze dobre", await zrob(0) && !await zrob(2) && await p.ev(`!$("seOld")`)); await p.klik("#seClose");
  const ot = await p.ev(`TASKS.find(t=>t.type==="open"&&t.answer==="$\\\\frac{243}{7}$").id`), wpisz = async v => { await p.ev(`startStudy([byId[${JSON.stringify(ot)}]])`); await p.ev(`$("sIn").value=${JSON.stringify(v)}`); await p.klik("#sCheck"); };
  await ust("near", false); await ust("sol", false); await ust("pv", false); await wpisz("34,71");
  w.ok("bez zaliczania przybliżeń: powtórka i przycisk „zaliczam”; rozwiązanie zwinięte, bez podglądu", await p.ev(`inReview(${JSON.stringify(ot)})&&!isDone(${JSON.stringify(ot)})&&!!$("sOverride")&&$("sFb").textContent.includes("nie jest zaliczone")&&!document.querySelector("#sFb details").open&&!$("pv")`)); await p.ev("closeStudy()");
  await ust("undone", true); await p.klik("#goStudy"); w.ok("„Ucz się”: domyślnie tylko niezrobione", await p.ev(`$("goU").checked`)); await p.klik("#goCancel"); await p.klik("#goPrn"); w.ok("wydruk: bez zmian", !await p.ev("go.undone")); await p.klik("#goCancel");

  /* arkusz */
  const ark = () => p.ev(`(()=>{startExam(SHEET_LIST.find(x=>x.level==="podstawowy"&&x.sheet.startsWith("Maj 2024")).k);const[a,b,c]=X.ids.filter(id=>byId[id].type==="abcd"&&!isDone(id)&&!results[id]);X.ans[a]=byId[a].answer.trim();X.ans[b]=byId[b].answer.trim()==="A"?"B":"A";const d=X.dur/60000;finishExam();const r={czas:d,dobre:isDone(a),zle:isDone(b),zlePow:inReview(b),puste:inReview(c)};closeStudy();store.del(EXAM_KEY);X=null;return r})()`);
  const a1 = await ark(); w.ok("arkusz domyślnie: 180 min, nic w zrobionych, puste w powtórce", a1.czas === 180 && !a1.dobre && a1.zlePow && a1.puste, a1);
  await p.ev("results={};saveResults()"); await ust("min", 240); await ust("doneX", true); await ust("empty", false); const a2 = await ark();
  w.ok("arkusz po zmianach: 240 min, dobre zrobione, puste pominięte, złe w powtórce", a2.czas === 240 && a2.dobre && !a2.zle && a2.zlePow && !a2.puste, a2);
  await ust("ai", false); w.ok("bez automatycznej oceny AI nic nie jest wysyłane", await p.ev(`(async()=>{store.set(AI_OK_KEY,String(AI_OK_VER));let n=0;const f=window.aiFetch;window.aiFetch=async()=>{n++;return{oceny:[]}};startExam(SHEET_LIST.find(x=>x.level==="podstawowy"&&x.sheet.startsWith("Maj 2024")).k);const t=X.ids.map(i=>byId[i]).find(t=>t.type==="proof");X.ans[t.id]="dowód";finishExam();await new Promise(r=>setTimeout(r,300));const g=!!$("xAiGo"),k=n;window.aiFetch=f;closeStudy();return k===0&&g})()`));
  w.ok("strona nie wystaje poza ekran", await p.ev("document.documentElement.scrollWidth<=innerWidth+1"));

  /* arkusz bez limitu czasu i ukryty zegar */
  await p.ev("closeStudy();store.del(EXAM_KEY);X=null;window.confirm=()=>true;1");
  await p.klik("#goExam"); await p.klik("#goZ"); w.ok("okno startu: informacja o braku limitu", await p.ev(`$("goI").textContent.includes("bez limitu czasu")&&!/minut/.test($("goI").textContent)`)); await p.klik("#goGo");
  const nt = await p.ev(`({nt:X.nt,zegar:!!$("xT"),pauza:!!$("xPause"),timer:!!xTimer})`); w.ok("bez limitu: nie ma zegara, pauzy ani odliczania", nt.nt && !nt.zegar && !nt.pauza && !nt.timer, nt);
  const wr = await p.ev(`(()=>{X.start-=9*36e5;saveExam();let h=true;Object.defineProperty(document,"hidden",{configurable:true,get:()=>h});document.dispatchEvent(new Event("visibilitychange"));const a=X.away;h=false;document.dispatchEvent(new Event("visibilitychange"));delete document.hidden;const ile=X.ids.length;closeStudy();updExamBtn();const t=$("goRes").textContent;X=loadExam();openExam();return{a,done:X.done,t,ile,pyt:!!$("xAwayBack")}})()`);
  w.ok("bez limitu: po 9 godzinach i zmianie karty arkusz trwa dalej, bez pytania", !wr.a && !wr.done && !wr.pyt && wr.t.includes("bez limitu czasu"), wr);
  const ko = await p.ev(`(()=>{finishExam();const t=$("studyBody").textContent,h=rawHist().at(-1);const s=syncCleanExam(JSON.parse(JSON.stringify(h)));renderHistory();const l=$("studyBody").textContent;closeStudy();store.del(EXAM_KEY);X=null;return{w:t.includes("Czas: bez limitu"),l:l.includes("bez limitu czasu"),s:s.nt,up:h.timeUp}})()`);
  w.ok("bez limitu: wynik, historia i synchronizacja to pamiętają", ko.w && ko.l && ko.s && !ko.up, ko);
  await ust("clock", false); const ze = await p.ev(`(()=>{startExam(SHEET_LIST[0].k);const v=()=>$("xT").getClientRects().length>0,a=v(),pz=!!$("xPause");closeStudy();updExamBtn();const t=$("goRes").textContent;X=loadExam();openExam();X.start=Date.now()-X.dur+14*6e4;tickExam();const b=v();X.start=Date.now()-X.dur-1;tickExam();const r={a,pz,t,b,koniec:X.done&&X.timeUp};closeStudy();store.del(EXAM_KEY);X=null;return r})()`);
  w.ok("ukryty zegar: pojawia się na ostatnie 15 minut, czas dalej kończy arkusz", !ze.a && ze.pz && !/\d:\d\d/.test(ze.t) && ze.b && ze.koniec, ze); await ust("clock", true);

  /* telefon: ramka aplikacji i lista sortowania */
  const ra = await p.ev(`(()=>{const r=[];if(innerWidth>640)return r;const A=$("appAnd"),I=$("appIos"),k=[A.className,I.className],ss=$("sortS"),cs=getComputedStyle(ss),cv=document.createElement("canvas").getContext("2d");
    for(const f of[100,125]){saveSet("font",f);for(const t of["","and","ios"]){A.classList.toggle("oth",t==="ios");I.classList.toggle("oth",t==="and");const h=$("appH"),rg=document.createRange();rg.selectNodeContents(h);const a=rg.getBoundingClientRect(),x=$("appBox").getBoundingClientRect();
      [A,I].filter(b=>b.getClientRects().length).forEach(b=>{const q=b.getBoundingClientRect();if(q.left<a.right&&q.top<a.bottom&&q.bottom>a.top||q.right>x.right||b.scrollWidth>b.clientWidth)r.push(["ramka",f,t,a.right,q.left])})}
      cv.font=cs.fontWeight+" "+cs.fontSize+" "+cs.fontFamily;const m=ss.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-20;if(f===100||innerWidth>350)[...ss.options].forEach(o=>{const s=cv.measureText(o.textContent).width;if(s>m)r.push(["sortowanie",f,o.textContent,Math.round(s),Math.round(m)])})}
    A.className=k[0];I.className=k[1];saveSet("font",100);return r})()`);
  w.ok("telefon: przycisk aplikacji nie zasłania napisu, nazwy sortowania się mieszczą", !ra.length, ra);

  /* licznik i ramka */
  await ust("cd", "pr"); w.ok("licznik: matura rozszerzona", await p.ev(`$("cd").hidden||$("cd").textContent.includes("rozszerzonej")&&$("cd").textContent.includes("11 maja")`), await p.ev(`$("cd").textContent`));
  await ust("cd", "off"); await ust("app", false); w.ok("licznik i ramka aplikacji ukryte", await p.ev(`$("cd").hidden&&!$("appBox").getClientRects().length`)); await ust("cd", "pp"); await ust("app", true);

  /* dzienny cel */
  await p.ev("store.del(DAY_KEY);1"); await ust("goal", 5); w.ok("cel: pasek od zera", await p.ev(`!$("gl").hidden&&$("glT").textContent==="Dzisiaj: 0 z 5 zadań"`), await p.ev(`$("glT").textContent`));
  const ce = await p.ev(`(()=>{const ids=TASKS.slice(0,5).map(t=>t.id);dayAdd(ids.slice(0,4));dayAdd(ids.slice(0,4));dayAdd([ids[4]],2);const a=$("glT").textContent,z=$("glS").textContent;dayDel(ids[4]);dayDel(ids[0]);const b=$("glT").textContent;
    const o=dayLoad(),d=n=>{const x=new Date();x.setDate(x.getDate()-n);return dayISO(x)};o.h[d(1)]=[6,5];o.h[d(2)]=[5,5];o.h[d(3)]=[4,5];o.h[d(4)]=[9,5];daySave(o);return{a,z,b,c:$("glS").textContent}})()`);
  w.ok("cel: bez powtórzeń, cofnięcie „Zrobione”, dni z rzędu", ce.a.startsWith("Cel na dziś zrobiony: 5") && ce.z === "1 dzień z rzędu" && ce.b === "Dzisiaj: 4 z 5 zadań" && ce.c === "2 dni z rzędu · rekord", ce);
  const re = await p.ev(`(()=>{const d=n=>{const x=new Date();x.setDate(x.getDate()-n);return dayISO(x)},t=(...dni)=>{const o=dayLoad();o.ids={};o.h={};dni.forEach(n=>{o.h[d(n)]=[5,5]});store.set(DAY_KEY,JSON.stringify(o));updGoal();return $("glS").textContent};
    return[t(),t(1),t(1,2,10,11,12,13),t(10,11,12),t(1,2,3,10,11)]})()`);
  w.ok("cel: rekord dni z rzędu", JSON.stringify(re) === JSON.stringify(["", "1 dzień z rzędu", "2 dni z rzędu · rekord: 4", "Rekord: 3 dni z rzędu", "3 dni z rzędu · rekord"]), re);
  const pl = await p.ev(`(()=>{const d=n=>{const x=new Date();x.setDate(x.getDate()-n);return dayISO(x)},r=[];for(const[od,ile]of[[0,1],[0,3],[1,3],[0,5],[0,7],[0,14],[0,30],[0,60],[0,99],[0,100],[0,250],[5,8]]){const o=dayLoad();o.ids={};o.h={};for(let i=0;i<ile;i++)o.h[d(od+i)]=[5,5];store.set(DAY_KEY,JSON.stringify(o));updGoal();
    r.push([$("glC").className,$("glN").textContent,+$("gl").classList.contains("g100"),(badgeList().match(/✓/g)||[]).length,document.documentElement.scrollWidth<=innerWidth+1].join("|"))}return r})()`);
  ["||0|0", "bdg b3|Plakietka „Dobry początek” zdobyta!|0|1", "bdg b3||0|1", "bdg b3||0|1", "bdg b7|Plakietka „Cały tydzień” zdobyta!|0|2", "bdg b14|Plakietka „Dwa tygodnie” zdobyta!|0|3",
    "bdg b30|Plakietka „Cały miesiąc” zdobyta!|0|4", "bdg b60|Plakietka „Żelazna regularność” zdobyta!|0|5", "bdg b60||0|5", "bdg b100|Plakietka „Setka” zdobyta!|1|6", "bdg b100||1|6", "||0|2"].forEach((x, i) => w.ok("plakietki: " + x, pl[i] === x + "|true", pl[i]));
  const wy1 = await p.ev(`(()=>{const d=n=>{const x=new Date();x.setDate(x.getDate()-n);return dayISO(x)},r=[];if(innerWidth>640)return r;for(const f of[100,125]){saveSet("font",f);let h0=0;for(const[od,ile,best]of[[0,0,0],[1,1,0],[0,4,0],[0,8,12],[0,20,30],[0,110,130],[0,110,0],[4,120,0]]){const o=dayLoad();o.ids={};o.h={};for(let i=0;i<best;i++)o.h[d(od+ile+2+i)]=[5,5];for(let i=0;i<ile;i++)o.h[d(od+i)]=[5,5];if(!od&&ile)for(let i=0;i<12;i++)o.ids["t"+i]=1;store.set(DAY_KEY,JSON.stringify(o));updGoal();
    const h=$("gl").getBoundingClientRect().height,s=$("glS").getBoundingClientRect(),c=$("glC").textContent?$("glC"):$("glR"),q=c.getBoundingClientRect();h0=h0||h;if(Math.abs(h-h0)>1||c.textContent&&(q.left<s.left-1||q.right>s.right+1||q.top>s.top+3))r.push([f,ile,best,h,h0,s.left,q.left,q.right,s.right])}}saveSet("font",100);return r})()`);
  w.ok("telefon: pasek celu ma stałą wysokość, a seria mieści się w wierszu", !wy1.length, wy1);
  const pk = await p.ev(`(()=>{const r=[];if(innerWidth>640)return r;for(const f of[100,125]){saveSet("font",f);renderSet();$("seBg").hidden=false;document.querySelectorAll("#seBody details").forEach(d=>{d.open=true});
    const b=[...document.querySelectorAll(".bdl .bdg")],kol=new Set(b.map(x=>Math.round(x.getBoundingClientRect().left))).size;if(b.length!==6||kol>3||f===100&&kol!==3||b.some(x=>x.scrollWidth>x.clientWidth))r.push([f,kol,b.map(x=>x.scrollWidth-x.clientWidth)])}
    saveSet("font",100);$("seBg").hidden=true;return r})()`);
  w.ok("telefon: plakietki w równych rzędach po 3, napisy się mieszczą", !pk.length, pk);
  await p.ev("store.del(DAY_KEY);1"); await odp(0, ab[0][1]); w.ok("cel: odpowiedź w „Ucz się” się liczy", await p.ev(`Object.keys(dayLoad().ids).length===1`)); await p.ev("closeStudy()");

  /* kopia zapasowa */
  const ko1 = await p.ev(`(()=>{const ids=TASKS.slice(0,3).map(t=>t.id);done=new Set(ids);saveDone();results[ids[0]]={ok:0,n:2,t:Date.now()-5000};saveResults();startExam(SHEET_LIST[0].k);X.ans[X.ids[0]]="A";saveExam();closeStudy();window.kopia=JSON.stringify(backupMake());window.ile=rawHist().length;
    const s=JSON.parse(kopia);store.set(SYNC_KEY,JSON.stringify({code:"ABCDEFGH12345678"}));const k2=JSON.stringify(backupMake());store.del(SYNC_KEY);
    done=new Set([TASKS[5].id]);saveDone();results={[ids[0]]:{ok:1,n:3,t:Date.now()}};saveResults();histWrite([]);store.del(EXAM_KEY);store.del(DAY_KEY);saveSet("goal",0);
    const m=backupLoad(kopia),x=loadExam();return{m,kod:k2.includes("ABCDEFGH12345678"),done:done.size===4,nowszy:results[ids[0]].ok===1&&results[ids[0]].n===3,hist:rawHist().length===window.ile&&window.ile>0,ark:!!x&&!x.done&&!!x.paused&&x.ans[x.ids[0]]==="A",dzien:Object.keys(dayLoad().ids).length,cel:SET.goal}})()`);
  w.ok("kopia: wczytanie dodaje postęp, zostawia nowsze wyniki, nie ma w niej kodu", ko1.m.startsWith("Wczytano kopię") && !ko1.kod && ko1.done && ko1.nowszy && ko1.hist && ko1.ark && ko1.dzien === 1 && ko1.cel === 5, ko1);
  w.ok("kopia: drugi raz nic nie dodaje", (await p.ev("backupLoad(kopia)")).includes("już tu był"));
  const zl = await p.ev(`(()=>{const a=JSON.stringify([...done]);const r=[backupLoad("x"),backupLoad("{}"),backupLoad("null"),backupLoad(JSON.stringify({typ:BK_TYPE,zrobione:5,wyniki:[1],historia:[{hid:1e12,k:"<img src=x>",ids:[1]},7],wydruki:{},arkusz:3,dni:{h:{x:1}},ustawienia:{min:7,theme:"<b>"}}))];renderHistory();closeStudy();return{r,same:a===JSON.stringify([...done]),min:SET.min}})()`);
  w.ok("kopia: obcy lub uszkodzony plik nic nie psuje", zl.r.slice(0, 3).every(x => x.includes("Nic nie zmieniono")) && zl.same && zl.min === 180, zl);

  /* czyszczenie */
  await p.klik("#goSet"); await p.ev(`document.querySelectorAll("#seBody details").forEach(d=>{d.open=true});1`);
  await p.ev(`document.querySelector('[data-clr="done"]').scrollIntoView({block:"center"});1`); await p.klik('[data-clr="done"]'); const c1 = await p.ev("done.size"); await p.klik('[data-clr="done"]'); w.ok("czyszczenie: dopiero drugie naciśnięcie kasuje", c1 > 0 && await p.ev("done.size") === 0, c1);
  const cz = await p.ev(`(()=>{const id=TASKS[0].id;results={[id]:{ok:0,n:1,t:5}};store.set(SYNC_KEY,JSON.stringify({code:syncNewCode(),p:1}));clearTimeout(syncT);const f=k=>CLEAR.find(c=>c[0]===k)[3]();f("rev");const a=!inReview(id)&&!!results[id];f("res");const b=!Object.keys(results).length,w=syncItem("r:"+id,1).v,q=("r:"+id) in syncQueue();f("hist");f("days");clearTimeout(syncT);
    results[id]={ok:0,n:1,t:5};syncApply([{k:"r:"+id,v:w}],true);const z=!results[id];store.del(SYNC_KEY);store.del(SYNC_Q_KEY);return{a,b,q,z,h:rawHist().length,d:!Object.keys(dayLoad().h).length&&!dayCnt(dayLoad().ids)}})()`);
  w.ok("czyszczenie: powtórka, wyniki (także na drugim urządzeniu), historia, cel", cz.a && cz.b && cz.q && cz.z && cz.h === 0 && cz.d, cz);
  w.ok("nowe elementy mieszczą się na ekranie", await p.ev(`(()=>{const m=$("seBg").firstElementChild;const a=m.scrollWidth<=m.clientWidth;closeSet();saveSet("goal",10);const g=document.documentElement.scrollWidth<=innerWidth+1;openGo("exam",$("goExam"));const d=$("goBg").firstElementChild;const e=d.scrollWidth<=d.clientWidth;closeGo();return a&&g&&e})()`));
}
