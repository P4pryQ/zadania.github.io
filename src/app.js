"use strict";
/* =====================================================================
   1. KONFIGURACJA  (tu uzupełniasz dane Web3Forms)
   ===================================================================== */
const WEB3FORMS_ENDPOINT_URL = "https://api.web3forms.com/submit"; // <- adres Web3Forms
const WEB3FORMS_ACCESS_KEY   = "f53dbade-cec1-44c1-8424-9a062cfa5afc"; // <- klucz dostępu Web3Forms
const PAGE_SIZE = 24;
const DONE_KEY = "cke_done_tasks_v1";          // localStorage: tablica id zrobionych zadań
const LEGACY_DONE_KEYS = ["matura_done_v1"];   // stare klucze – przenoszone jednorazowo do DONE_KEY
const PREFS_KEY = "cke_done_prefs_v1";         // localStorage: filtr „Status” i „tylko niezrobione”
const REPORT_CATEGORIES = ["Błędny wzór / potęga / ułamek","Błędna odpowiedź lub rozwiązanie","Śmieci z PDF-a / formatowanie","Zły dział lub brak rysunku","Inne"];
const TYPE_LABEL = {abcd:"zamknięte",pf:"zamknięte",open:"otwarte",proof:"dowód"};
const SORTS = [["new","Arkusze: od najnowszych"],["old","Arkusze: od najstarszych"],["easy","Trudność: od łatwych"],["hard","Trudność: od trudnych"],["ptsd","Punkty: od największej liczby"],["ptsa","Punkty: od najmniejszej liczby"],["dz","Dział (A–Z)"],["rnd","Losowo"]];
const MATH_BUTTONS = [["a/b","()/()",5],["x²","^2",0],["xⁿ","^()",1],["√","√()",1],["π","π",0],["sin","sin()",1],["cos","cos()",1],["tg","tg()",1],["log","log()",1],["≤","≤",0],["≥","≥",0],["∞","∞",0],["∈","∈",0],["∪","∪",0],["±","±",0],["( )","()",1],["|x|","||",1]];
const JUNK_LINES = [/^brudnopis$/i,/nie podlega ocenie/i,/^matematyka$/i,/^poziom (podstawowy|rozszerzony)$/i,/^formuła 2023$/i,/^egzamin maturalny/i,/^strona \d+ z \d+/i,/^mmap-/i,/więcej arkuszy/i,/rozporządzenie ministra/i];

/* =====================================================================
   2. DANE  (czytane z <script id="tasks-data"> – pola: question, answer, solution)
   ===================================================================== */
const TASKS = JSON.parse(document.getElementById("tasks-data").textContent);
const IMAGES = JSON.parse(document.getElementById("images-data").textContent);
const MONTHS = {Marzec:3,Maj:5,Czerwiec:6,"Sierpień":8,"Grudzień":12};
const DIFF_RANK = {"łatwe":0,"średnie":1,"trudne":2};
const $ = id => document.getElementById(id);
const byId = {};
TASKS.forEach((t,i)=>{ t.i=i; byId[t.id]=t; t.kind=TYPE_LABEL[t.type]; 
  const m=t.sheet.match(/^(\S+) (\d{4})/); t.sheetKey=m?(+m[2])*100+(MONTHS[m[1]]||0):202300;
  const p=t.number.split("."); t.numKey=(+p[0])*100+(+p[1]||0);
  t.search=plain([t.question,Object.values(t.options||{}).join(" "),t.section,t.topic,t.sheet,t.number].join(" ")); });
const SECTIONS = [...new Set(TASKS.map(t=>t.section))].sort((a,b)=>a.localeCompare(b,"pl"));
const topicsOf = sec => [...new Set(TASKS.filter(t=>!sec||t.section===sec).map(t=>t.topic))].sort((a,b)=>a.localeCompare(b,"pl"));

/* =====================================================================
   3. NARZĘDZIA: tekst, wzory, porównywanie odpowiedzi
   ===================================================================== */
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function plain(s){return String(s).replace(/\[\[FIG:[^\]]+\]\]/g," ").replace(/\\[a-zA-Z]+/g," ").replace(/[$^_{}]/g," ").replace(/\s+/g," ").toLowerCase().trim()}
function cleanLines(s){return String(s||"").split("\n").map(l=>l.trim()).filter(l=>l&&!JUNK_LINES.some(r=>r.test(l)))}
function rich(s){return cleanLines(s).map(l=>{
  const m=l.match(/^\[\[FIG:([^\]]+)\]\]$/);
  if(m) return IMAGES[m[1]]?'<img class="fi" src="'+IMAGES[m[1]]+'" alt="rysunek do zadania">':"";
  const eq=/^\$[^$]*\$$/.test(l);
  return '<div class="ln'+(eq?" eq":"")+'">'+esc(l)+"</div>";}).join("")}
function typeset(el,n){n=n||0;if(window.MathJax&&MathJax.typesetPromise){MathJax.typesetPromise([el]).catch(()=>{})}else if(n<40){setTimeout(()=>typeset(el,n+1),500)}}
function plural(n){return n===1?"zadanie":(n%10>=2&&n%10<=4&&(n%100<10||n%100>=20))?"zadania":"zadań"}
function optionsHTML(t){return t.options?'<div class="opts">'+["A","B","C","D"].map(k=>'<div class="opt"><b>'+k+'.</b><span>'+esc(t.options[k])+"</span></div>").join("")+"</div>":""}
function questionHTML(t){return rich(t.question)+optionsHTML(t)}
function answerHTML(t){
  if(t.type==="abcd"){const k=t.answer.trim();return "<b>"+esc(k)+".</b> "+(t.options&&t.options[k]?esc(t.options[k]):"")}
  return rich(t.answer)||'<span class="muted">Brak odpowiedzi w bazie.</span>'}
function solutionHTML(t){return t.solution?rich(t.solution):'<span class="muted">Brak rozwiązania krok po kroku w bazie'+(t.type==="proof"?".":" – podana jest tylko odpowiedź.")+"</span>"}
/* normalizacja zapisu wyniku (LaTeX z bazy i tekst wpisany przez użytkownika) */
function normAns(s){
  s=String(s).toLowerCase().replace(/\$/g,"").replace(/\\left|\\right|\\,|\\!|\;|\\ |\\quad/g,"").replace(/\\dfrac|\\tfrac/g,"\\frac");
  for(let i=0;i<6;i++){s=s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g,"(($1)/($2))").replace(/\\sqrt\[(\d+)\]\{([^{}]*)\}/g,"root$1($2)").replace(/\\sqrt\{([^{}]*)\}/g,"sqrt($1)")}
  s=s.replace(/\\operatorname\{(\w+)\}/g,"$1").replace(/\\(sin|cos|log|ln|tg|ctg)\b/g,"$1").replace(/\\cdot|\\times|·|⋅|×|∙/g,"*").replace(/\\pi|π/g,"pi").replace(/√/g,"sqrt").replace(/\\le(q)?\b|≤/g,"<=").replace(/\\ge(q)?\b|≥/g,">=")
   .replace(/\\infty|∞/g,"inf").replace(/\\in\b|∈/g,"in").replace(/\\cup|∪/g,"u").replace(/\\pm|±/g,"+-").replace(/\\circ|°|\^\{\\circ\}/g,"").replace(/\\%|%/g,"")
   .replace(/[−–—]/g,"-").replace(/²/g,"^2").replace(/³/g,"^3").replace(/\^\{([^{}]*)\}/g,"^($1)").replace(/_\{([^{}]*)\}/g,"_$1").replace(/\s+/g,"").replace(/[{}]/g,"").replace(/\.$/,"");
  s=s.replace(/\^\((\w)\)/g,"^$1");
  for(let i=0;i<4;i++){s=s.replace(/\(\(((?:[^()]|\([^()]*\))*)\)\/\(((?:[^()]|\([^()]*\))*)\)\)/g,"$1/$2").replace(/(^|[^a-z\d])\((-?\d+(?:\.\d+)?|[a-z])\)/g,"$1$2")}
  s=s.replace(/sqrt(\d+(?:\.\d+)?|[a-z])/g,"sqrt($1)").replace(/root(\d+)(\d+|[a-z])/g,"root$1($2)");
  if(!/[()\[\]]/.test(s)) s=s.replace(/(\d),(\d)/g,"$1.$2");
  s=s.replace(/(\d|\))(zł|cm\^?2?|dm\^?2?|mm|m\^?2?|kg|mg|g|jednostek|stopni)+$/,"$1");
  s=s.replace(/^[a-z](_\w+)?(\([a-z]\))?(=|in)(?=.)/,"");
  return s}
function numVal(s){
  if(!/^[0-9a-z+\-*\/().^]+$/.test(s)) return null;
  let e=s.replace(/root(\d+)\(/g,"Math.pow(1,0)*(0+").replace(/(\d|\))(?=sqrt|pi|\()/g,"$1*").replace(/sqrt/g,"Math.sqrt").replace(/pi/g,"Math.PI").replace(/\^/g,"**");
  if(/[a-z]/.test(e.replace(/Math\.(sqrt|PI|pow)/g,""))) return null;
  try{const v=Function('"use strict";return ('+e+")")();return typeof v==="number"&&isFinite(v)?v:null}catch(x){return null}}
function sameAnswer(user,correct){
  const a=normAns(user),b=normAns(correct); if(!a) return false; if(a===b) return true;
  const x=numVal(a),y=numVal(b); return x!==null&&y!==null&&Math.abs(x-y)<=1e-9*Math.max(1,Math.abs(x),Math.abs(y))}

/* =====================================================================
   4. POSTĘP („Zrobione”): localStorage (bez kont i backendu)
      - zapisywana jest tablica unikalnych id zadań (nigdy indeksów listy),
      - każdy dostęp do localStorage jest w try/catch – zablokowany storage
        (tryb prywatny, brak miejsca, sandbox) nie psuje reszty strony,
      - opcjonalna synchronizacja z kontem działa tylko w środowisku Claude
        (obiekt `claude`); na GitHub Pages jest po prostu pomijana.
   ===================================================================== */
const store={
  get(k){try{return window.localStorage.getItem(k)}catch(e){return null}},
  set(k,v){try{window.localStorage.setItem(k,v);return true}catch(e){return false}},
  del(k){try{window.localStorage.removeItem(k)}catch(e){}}};
let done=new Set(),storageOk=true,dbRef=null,dbReady=false,dbTimer=null;
function parseIds(raw){try{const a=JSON.parse(raw);return Array.isArray(a)?[...new Set(a.filter(x=>typeof x==="string"&&x))]:[]}catch(e){return[]}}
function loadDone(){
  let raw=store.get(DONE_KEY);
  if(raw===null){const old=LEGACY_DONE_KEYS.find(k=>store.get(k)!==null);
    if(old){done=new Set(parseIds(store.get(old)));if(saveDone())LEGACY_DONE_KEYS.forEach(k=>store.del(k))}return}
  done=new Set(parseIds(raw))}
function saveDone(){storageOk=store.set(DONE_KEY,JSON.stringify([...done]));return storageOk}
function saveRemote(){if(!dbRef||!dbReady)return;clearTimeout(dbTimer);dbTimer=setTimeout(()=>{dbRef.set({done:[...done],updated:Date.now()}).catch(()=>{})},400)}
function setDone(id,v){if(v)done.add(id);else done.delete(id);saveDone();saveRemote()}
function isDone(id){return done.has(id)}
/* licznik liczy tylko id istniejących zadań (stare id z usuniętych zadań zostają w zapisie, ale nie zawyżają postępu) */
function doneCount(){let n=0;TASKS.forEach(t=>{if(done.has(t.id))n++});return n}
function updateProgress(){const n=doneCount();
  $("prog").textContent="Zrobione: "+n+" / "+TASKS.length+(storageOk?"":" · uwaga: przeglądarka blokuje zapis, postęp zniknie po zamknięciu strony");
  $("pb").style.width=(100*n/TASKS.length)+"%";$("rstDone").disabled=!n}
/* odświeża karty, liczniki i filtr „Status” po zmianie zbioru zrobionych z zewnątrz (reset, inna karta, konto) */
function refreshDoneUI(){
  if(F.status!==ALL){applyFilters();return}
  document.querySelectorAll("#list .card").forEach(c=>{const d=isDone(c.dataset.id);c.classList.toggle("dn",d);const i=c.querySelector(".chk input");if(i)i.checked=d});
  updateProgress()}
function loadPrefs(){try{const p=JSON.parse(store.get(PREFS_KEY)||"{}");
  if([ALL,"do zrobienia","zrobione"].includes(p.status))F.status=p.status;$("sU").checked=!!p.onlyUndone}catch(e){}}
function savePrefs(){store.set(PREFS_KEY,JSON.stringify({status:F.status,onlyUndone:$("sU").checked}))}
let resetArmed=null;
function bindDone(){
  const b=$("rstDone"),label=b.textContent;
  const disarm=()=>{clearTimeout(resetArmed);resetArmed=null;b.textContent=label;b.classList.remove("dng")};
  b.onclick=()=>{
    if(!resetArmed){b.textContent="Na pewno? Kliknij ponownie ("+doneCount()+")";b.classList.add("dng");resetArmed=setTimeout(disarm,4000);return}
    disarm();done.clear();saveDone();saveRemote();refreshDoneUI()};
  $("sU").addEventListener("change",savePrefs);
  /* zmiana w innej karcie przeglądarki */
  window.addEventListener("storage",e=>{if(e.key===DONE_KEY){done=new Set(parseIds(e.newValue||"[]"));refreshDoneUI()}})}
async function initRemote(){try{
  if(typeof claude==="undefined"||!claude||!claude.use)return;
  const db=await claude.use("db"),user=await claude.use("user");if(!db||!user)return;const id=await user.id();if(!id)return;
  dbRef=db.doc("data/users/"+id+"/progress");const snap=await dbRef.get();
  if(snap.metadata&&snap.metadata.fromCache&&!snap.exists)return;
  if(snap.exists){done=new Set(parseIds(JSON.stringify((snap.data()||{}).done||[])));saveDone()}
  dbReady=true;if(!snap.exists&&done.size)saveRemote();
  refreshDoneUI()
 }catch(e){}}

/* =====================================================================
   5. FILTRY, SORTOWANIE, LISTA ZADAŃ
   ===================================================================== */
const ALL="wszystkie";
const DEFAULT_FILTERS={level:ALL,kind:ALL,diff:ALL,status:ALL,section:"",topic:"",figure:"",query:"",queryRaw:"",sort:"new"};
let F={...DEFAULT_FILTERS},filtered=[],shown=0,rndKeys=null;
function seg(id,vals,cur,set,label){const el=$(id);el.innerHTML="";vals.forEach(v=>{const b=document.createElement("button");b.textContent=label?label(v):v;b.setAttribute("aria-pressed",v===cur);b.onclick=()=>set(v);el.appendChild(b)})}
function fillSelect(el,vals,first,cur){el.innerHTML="";const o=document.createElement("option");o.value="";o.textContent=first;el.appendChild(o);vals.forEach(v=>{const p=document.createElement("option");p.value=v;p.textContent=v;el.appendChild(p)});el.value=cur||""}
function renderControls(){
  seg("fL",[ALL,"podstawowy","rozszerzony"],F.level,v=>{F.level=v;applyFilters()});
  seg("fP",[ALL,"zamknięte","otwarte","dowód"],F.kind,v=>{F.kind=v;applyFilters()});
  seg("fT",[ALL,"łatwe","średnie","trudne"],F.diff,v=>{F.diff=v;applyFilters()});
  seg("fS",[ALL,"do zrobienia","zrobione"],F.status,v=>{F.status=v;savePrefs();applyFilters()});
  fillSelect($("fD"),SECTIONS,"wszystkie działy",F.section);fillSelect($("fM"),topicsOf(F.section),"wszystkie tematy",F.topic);
  $("fG").value=F.figure;$("q").value=F.queryRaw;$("sortS").value=F.sort}
function matches(t){return (F.level===ALL||t.level===F.level)&&(F.kind===ALL||t.kind===F.kind)&&(F.diff===ALL||t.difficulty===F.diff)&&(!F.section||t.section===F.section)&&(!F.topic||t.topic===F.topic)
  &&(!F.figure||(F.figure==="1")===t.has_figure)&&(F.status===ALL||(F.status==="zrobione")===isDone(t.id))&&(!F.query||F.query.split(" ").every(w=>t.search.includes(w)))}
function compare(a,b){let r=0;const s=F.sort;
  if(s==="new")r=b.sheetKey-a.sheetKey;else if(s==="old")r=a.sheetKey-b.sheetKey;else if(s==="easy")r=DIFF_RANK[a.difficulty]-DIFF_RANK[b.difficulty]||a.points-b.points;
  else if(s==="hard")r=DIFF_RANK[b.difficulty]-DIFF_RANK[a.difficulty]||b.points-a.points;else if(s==="ptsd")r=b.points-a.points;else if(s==="ptsa")r=a.points-b.points;
  else if(s==="dz")r=a.section.localeCompare(b.section,"pl")||a.topic.localeCompare(b.topic,"pl");else if(s==="rnd")r=rndKeys[a.i]-rndKeys[b.i];
  return r||a.level.localeCompare(b.level)||a.sheetKey-b.sheetKey||a.numKey-b.numKey||a.i-b.i}
function applyFilters(){if(F.sort==="rnd"&&!rndKeys)rndKeys=TASKS.map(Math.random);if(F.sort!=="rnd")rndKeys=null;
  filtered=TASKS.filter(matches).sort(compare);shown=0;$("list").innerHTML="";renderControls();showMore();
  $("cnt").textContent="Znaleziono: "+filtered.length+" "+plural(filtered.length);$("sN").max=filtered.length||1;updateProgress()}
function cardHTML(t){
  const dn=isDone(t.id),tabs=[];
  if(t.type!=="proof")tabs.push('<details><summary>Wynik</summary><div class="ans">'+answerHTML(t)+"</div></details>");
  tabs.push('<details><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+"</div></details>");
  return '<article class="card'+(dn?" dn":"")+'" data-id="'+esc(t.id)+'"><header class="ch"><div><span class="nr">Zadanie '+esc(t.number)+'</span><span class="src">'+esc(t.sheet)+" · s. "+t.page+"</span></div>"
   +'<label class="chk"><input type="checkbox"'+(dn?" checked":"")+"> Zrobione</label></header>"
   +'<div class="bds"><span class="bd">'+t.level+'</span><span class="bd">'+t.difficulty+'</span><span class="bd">'+t.kind+'</span><span class="bd">'+esc(t.section)+'</span><span class="bd">'+esc(t.topic)+'</span><span class="bd">'+t.points+" pkt</span></div>"
   +'<div class="d">'+questionHTML(t)+"</div>"+tabs.join("")+'<div class="foot"><button class="lnk" data-report="'+esc(t.id)+'">Zgłoś błąd</button></div></article>'}
function showMore(){
  const sl=filtered.slice(shown,shown+PAGE_SIZE);
  if(!sl.length&&!shown){$("list").innerHTML='<div class="empty">Brak zadań dla tych filtrów.</div>'}
  else{const w=document.createElement("div");w.innerHTML=sl.map(cardHTML).join("");$("list").appendChild(w);typeset(w)}
  shown+=sl.length;const b=$("more");b.hidden=shown>=filtered.length;b.textContent="Pokaż więcej ("+Math.min(PAGE_SIZE,filtered.length-shown)+" z "+(filtered.length-shown)+" pozostałych)"}
function bindList(){
  $("more").onclick=showMore;
  $("list").addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open&&!d.dataset.t){d.dataset.t=1;typeset(d)}},true);
  $("list").addEventListener("change",e=>{if(e.target.type!=="checkbox")return;const c=e.target.closest(".card");setDone(c.dataset.id,e.target.checked);c.classList.toggle("dn",e.target.checked);updateProgress()});
  $("list").addEventListener("click",e=>{const b=e.target.closest("[data-report]");if(b)openReport(b.dataset.report)});
  let qt;$("q").addEventListener("input",e=>{clearTimeout(qt);const v=e.target.value;qt=setTimeout(()=>{F.query=plain(v);F.queryRaw=v;applyFilters()},220)});
  $("fD").onchange=e=>{F.section=e.target.value;F.topic="";applyFilters()};$("fM").onchange=e=>{F.topic=e.target.value;applyFilters()};$("fG").onchange=e=>{F.figure=e.target.value;applyFilters()};
  const so=$("sortS");SORTS.forEach(s=>{const o=document.createElement("option");o.value=s[0];o.textContent=s[1];so.appendChild(o)});so.onchange=e=>{F.sort=e.target.value;rndKeys=null;applyFilters()};
  $("rst").onclick=()=>{F={...DEFAULT_FILTERS};rndKeys=null;savePrefs();applyFilters()}}

/* =====================================================================
   6. ZGŁASZANIE BŁĘDÓW (Web3Forms + kopiowanie)
   ===================================================================== */
let reportTask=null;
function reportText(t){return["ZGŁOSZENIE BŁĘDU W ZADANIU","ID zadania: "+t.id,"Arkusz: "+t.sheet+" ("+t.level+")","Numer zadania: "+t.number,"Strona PDF arkusza: "+t.page,"Kategoria: "+$("rpCat").value,"Opis: "+($("rpDesc").value.trim()||"(brak opisu)"),"","Aktualna treść zadania (question):",t.question+(t.options?"\n"+["A","B","C","D"].map(k=>k+". "+t.options[k]).join("\n"):"")].join("\n")}
function setStatus(msg,cls){const s=$("rpSt");s.textContent=msg;s.className="st "+(cls||"")}
function openReport(id){reportTask=byId[id];const t=reportTask;
  $("rpPrev").innerHTML="<b>ID:</b> "+esc(t.id)+"<br><b>Arkusz:</b> "+esc(t.sheet)+" · <b>zadanie:</b> "+esc(t.number)+" · <b>strona PDF:</b> "+t.page;
  const c=$("rpCat");c.innerHTML="";REPORT_CATEGORIES.forEach(x=>{const o=document.createElement("option");o.textContent=x;c.appendChild(o)});
  $("rpDesc").value="";setStatus("");$("rpSend").disabled=false;$("rpBg").hidden=false;$("rpDesc").focus()}
function closeReport(){$("rpBg").hidden=true;reportTask=null}
async function sendReport(){
  const t=reportTask;if(!t)return;
  if(!$("rpDesc").value.trim()){setStatus("Opisz krótko problem przed wysłaniem.","er");$("rpDesc").focus();return}
  $("rpSend").disabled=true;setStatus("Wysyłanie…");
  const payload={access_key:WEB3FORMS_ACCESS_KEY,subject:"Zgłoszenie błędu: "+t.id,from_name:"Baza zadań maturalnych",task_id:t.id,sheet:t.sheet,task_number:t.number,pdf_page:t.page,category:$("rpCat").value,description:$("rpDesc").value.trim(),question:t.question,message:reportText(t)};
  try{const r=await fetch(WEB3FORMS_ENDPOINT_URL,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(payload)});
    const j=await r.json().catch(()=>({}));
    if(r.ok&&j.success!==false){setStatus("Dziękuję! Zgłoszenie zostało wysłane.","ok");$("rpDesc").value=""}
    else{setStatus("Nie udało się wysłać ("+(j.message||r.status)+"). Użyj „Kopiuj tekst zgłoszenia”.","er");$("rpSend").disabled=false}
  }catch(e){setStatus("Brak połączenia z Web3Forms. Użyj „Kopiuj tekst zgłoszenia”.","er");$("rpSend").disabled=false}}
async function copyReport(){
  if(!reportTask)return;const txt=reportText(reportTask);
  try{await navigator.clipboard.writeText(txt);setStatus("Skopiowano tekst zgłoszenia.","ok")}
  catch(e){const a=document.createElement("textarea");a.value=txt;a.style.position="fixed";a.style.opacity="0";document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand("copy")}catch(x){}a.remove();setStatus(ok?"Skopiowano tekst zgłoszenia.":"Nie udało się skopiować – zaznacz tekst ręcznie.",ok?"ok":"er")}}
function bindReport(){
  $("rpSend").onclick=sendReport;$("rpCopy").onclick=copyReport;$("rpCancel").onclick=closeReport;
  $("rpBg").addEventListener("mousedown",e=>{if(e.target===$("rpBg"))closeReport()});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("rpBg").hidden)closeReport()})}

/* =====================================================================
   7. TRYB NAUKI (losowanie z filtrów: zamknięte, otwarte, dowody)
   ===================================================================== */
let S=null;
function shuffled(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function startStudy(list){S={list,i:0,res:[],answered:false};$("study").hidden=false;document.body.style.overflow="hidden";renderStudy()}
function closeStudy(){$("study").hidden=true;document.body.style.overflow="";S=null;$("study").scrollTop=0}
function studyStart(){let pool=filtered.slice();if($("sU").checked)pool=pool.filter(t=>!isDone(t.id));
  if(!pool.length){alert("Brak zadań do nauki dla tych filtrów.");return}
  const n=Math.max(1,Math.min(pool.length,parseInt($("sN").value)||10));startStudy(shuffled(pool).slice(0,n))}
function head(){const n=S.list.length;return'<div class="shd"><b>Tryb nauki · zadanie '+(S.i+1)+" / "+n+'</b><button id="sExit">Zakończ</button></div><div class="sbar"><i style="width:'+(100*S.i/n)+'%"></i></div>'}
function renderStudy(){
  if(S.i>=S.list.length){return renderSummary()}
  const t=S.list[S.i];S.answered=false;
  let h=head()+'<div class="card"><div class="bds" style="margin:0 0 8px"><span class="bd">'+t.level+'</span><span class="bd">'+t.difficulty+'</span><span class="bd">'+t.kind+'</span><span class="bd">'+esc(t.section)+'</span><span class="bd">'+t.points+" pkt</span></div>"
   +'<div class="d" style="margin-top:6px">'+rich(t.question)+(t.type==="abcd"?"":optionsHTML(t))+"</div>";
  if(t.type==="abcd"){h+=["A","B","C","D"].map(k=>'<button class="optb" data-opt="'+k+'"><b>'+k+".</b><span>"+(t.options?esc(t.options[k]):"(zobacz rysunek w treści)")+"</span></button>").join("")}
  else if(t.type==="pf"){const n=t.answer.split(",").length;for(let k=0;k<n;k++)h+='<div class="pfr"><span>Stwierdzenie '+(k+1)+':</span><div class="seg" data-pf="'+k+'"><button data-v="P" aria-pressed="false">P</button><button data-v="F" aria-pressed="false">F</button></div></div>';h+='<div class="btns"><button class="pri" id="sCheck">Sprawdź</button></div>'}
  else if(t.type==="open"){h+='<input type="text" class="sinp" id="sIn" placeholder="Wpisz wynik, np. 3/4 lub √3 lub (-2,5)" autocomplete="off"><div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-ins="'+i+'">'+esc(b[0])+"</button>").join("")+'</div><div class="btns"><button class="pri" id="sCheck">Sprawdź</button><button id="sSkip">Nie wiem</button></div>'}
  else{h+='<details id="sSol"><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+'</div></details><div class="btns"><button class="pri" data-self="1">Zrobiłem(am) zadanie</button><button data-self="0">Nie zrobiłem(am)</button></div>'}
  h+='<div id="sFb"></div></div>';$("studyBody").innerHTML=h;typeset($("studyBody"));$("study").scrollTop=0;const inp=$("sIn");if(inp)inp.focus()}
function finishItem(ok,fbHTML){
  const t=S.list[S.i];S.answered=true;S.res.push({t,ok});
  $("sFb").innerHTML='<div class="fb '+(ok?"good":"bad")+'">'+fbHTML+'</div>'+(t.type==="proof"?"":'<details open><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+"</div></details>")
   +'<div class="btns"><button class="pri" id="sNext">'+(S.i+1>=S.list.length?"Zobacz podsumowanie":"Dalej")+"</button></div>";typeset($("sFb"));$("sNext").focus()}
function checkAbcd(k){const t=S.list[S.i],good=t.answer.trim();
  document.querySelectorAll(".optb").forEach(b=>{b.disabled=true;if(b.dataset.opt===good)b.classList.add("good");else if(b.dataset.opt===k)b.classList.add("bad")});
  finishItem(k===good,k===good?"Dobrze! Poprawna odpowiedź: <b>"+good+"</b>.":"Niepoprawnie. Poprawna odpowiedź: <b>"+good+"</b>.")}
function checkPf(){const t=S.list[S.i],want=t.answer.split(",").map(x=>x.trim()),got=[...document.querySelectorAll("[data-pf]")].map(g=>{const b=g.querySelector('[aria-pressed="true"]');return b?b.dataset.v:""});
  if(got.some(x=>!x)){alert("Zaznacz P lub F przy każdym stwierdzeniu.");return}
  const ok=got.every((v,i)=>v===want[i]);document.querySelectorAll("#sCheck").forEach(b=>b.disabled=true);finishItem(ok,(ok?"Dobrze! ":"Niepoprawnie. ")+"Poprawne odpowiedzi: <b>"+esc(want.join(", "))+"</b>.")}
function checkOpen(skip){const t=S.list[S.i],v=$("sIn").value;const ok=!skip&&sameAnswer(v,t.answer);
  $("sIn").disabled=true;document.querySelectorAll("#sCheck,#sSkip,[data-ins]").forEach(b=>b.disabled=true);
  let fb=ok?"Dobrze! Wynik: ":(skip?"Poprawny wynik: ":"Niepoprawnie (lub inny zapis). Poprawny wynik: ");
  fb+='<span class="ln">'+esc(t.answer.indexOf("$")>=0?t.answer:"$"+t.answer+"$")+"</span>";
  if(!ok&&!skip)fb+='<div class="btns"><button id="sOverride">To samo, tylko inny zapis – zaliczam</button></div>';
  finishItem(ok,fb)}
function insertMath(i){const inp=$("sIn"),b=MATH_BUTTONS[i],s=inp.selectionStart,e=inp.selectionEnd;inp.value=inp.value.slice(0,s)+b[1]+inp.value.slice(e);const p=s+b[1].length-b[2];inp.focus();inp.setSelectionRange(p,p)}
function renderSummary(){
  const good=S.res.filter(r=>r.ok).length,bad=S.res.filter(r=>!r.ok);
  let h='<div class="shd"><b>Podsumowanie</b><button id="sExit">Zamknij</button></div><div class="sum">Dobrze zrobione: '+good+" / "+S.res.length+"</div>";
  h+='<div class="btns" style="margin:0 0 14px"><button class="pri" id="sAgain"'+(bad.length?"":" disabled")+'>Powtórz błędne ('+bad.length+')</button><button id="sMark"'+(good?"":" disabled")+'>Oznacz poprawne jako zrobione</button></div>';
  if(!bad.length)h+='<p>Wszystkie zadania zaliczone. Świetnie!</p>';
  else{h+="<h3>Do powtórki</h3>";bad.forEach(r=>{const t=r.t;
    h+='<div class="card"><div class="ch"><div><span class="nr">Zadanie '+esc(t.number)+'</span><span class="src">'+esc(t.sheet)+"</span></div></div><div class=\"d\">"+rich(t.question)+optionsHTML(t)+"</div>"
     +(t.type==="proof"?"":'<div class="ans"><b>Odpowiedź:</b> '+answerHTML(t)+"</div>")+'<details open><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+"</div></details></div>"})}
  $("studyBody").innerHTML=h;typeset($("studyBody"));$("study").scrollTop=0}
function bindStudy(){
  $("sGo").onclick=studyStart;
  $("studyBody").addEventListener("click",e=>{if(!S)return;const b=e.target.closest("button");if(!b)return;
    if(b.id==="sExit"){closeStudy();return}
    if(b.dataset.opt&&!S.answered){checkAbcd(b.dataset.opt);return}
    if(b.closest("[data-pf]")&&!S.answered){const g=b.closest("[data-pf]");g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));return}
    if(b.id==="sCheck"&&!S.answered){S.list[S.i].type==="pf"?checkPf():checkOpen(false);return}
    if(b.id==="sSkip"&&!S.answered){checkOpen(true);return}
    if(b.dataset.ins!==undefined&&!S.answered){insertMath(+b.dataset.ins);return}
    if(b.dataset.self!==undefined&&!S.answered){const ok=b.dataset.self==="1";document.querySelectorAll("[data-self]").forEach(x=>x.disabled=true);finishItem(ok,ok?"Zaliczone.":"Do powtórki – rozwiązanie zobaczysz w podsumowaniu.");return}
    if(b.id==="sOverride"){const r=S.res[S.res.length-1];r.ok=true;const fb=document.querySelector("#sFb .fb");fb.className="fb good";b.remove();return}
    if(b.id==="sNext"){S.i++;renderStudy();return}
    if(b.id==="sAgain"){startStudy(shuffled(S.res.filter(r=>!r.ok).map(r=>r.t)));return}
    if(b.id==="sMark"){S.res.filter(r=>r.ok).forEach(r=>setDone(r.t.id,true));b.textContent="Zapisano jako zrobione";b.disabled=true;updateProgress()}});
  $("studyBody").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="sIn"&&S&&!S.answered){e.preventDefault();checkOpen(false)}})}

/* =====================================================================
   8. POWRÓT NA GÓRĘ (filtry chowają się przy przewijaniu w dół)
   ===================================================================== */
function bindToTop(){
  const btn=$("toTop"),bar=document.querySelector(".bar");
  btn.onclick=()=>{window.scrollTo({top:0,behavior:"smooth"});setTimeout(()=>$("q").focus({preventScroll:true}),400)};
  if("IntersectionObserver" in window){new IntersectionObserver(es=>{btn.hidden=es[0].isIntersecting||es[0].boundingClientRect.top>0}).observe(bar)}
  else{const f=()=>{btn.hidden=bar.getBoundingClientRect().bottom>0};window.addEventListener("scroll",f,{passive:true});f()}}

/* =====================================================================
   9. START
   ===================================================================== */
$("tot").textContent=TASKS.length+" zadań";
loadDone();loadPrefs();bindList();bindDone();bindReport();bindStudy();bindToTop();applyFilters();initRemote();

