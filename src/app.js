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
  if(!Array.isArray(t.formulas))t.formulas=[String(t.formula||"2023")];delete t.formula;t.also=t.also||[];

  const m=t.sheet.match(/^(\S+) (\d{4})/); t.sheetKey=m?(+m[2])*100+(MONTHS[m[1]]||0):202300;
  const p=t.number.split("."); t.numKey=(+p[0])*100+(+p[1]||0);
  t.search=taskSearch(t); });
const SECTIONS = [...new Set(TASKS.map(t=>t.section))].sort((a,b)=>a.localeCompare(b,"pl"));
const topicsOf = sec => [...new Set(TASKS.filter(t=>!sec||t.section===sec).map(t=>t.topic))].sort((a,b)=>a.localeCompare(b,"pl"));

/* =====================================================================
   3. NARZĘDZIA: tekst, wzory, porównywanie odpowiedzi
   ===================================================================== */
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function taskSearch(t){return plain([t.question,Object.values(t.options||{}).join(" "),t.section,t.topic,t.sheet,t.number,...(t.also||[]).map(a=>a.sheet+" "+a.number)].join(" "))}
/* „formuła 2015 · 2023” – zadanie scalone należy do obu formuł */
const formulaLabel=t=>"formuła "+[...t.formulas].sort().join(" · ");
const alsoHTML=t=>(t.also||[]).length?'<div class="src als">także: '+t.also.map(a=>esc(a.sheet)+", zad. "+esc(a.number)+" · s. "+esc(a.page)).join("; ")+"</div>":"";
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
const FORMULAS=["2023","2015"];
const DEFAULT_FILTERS={formula:ALL,level:ALL,kind:ALL,diff:ALL,status:ALL,section:"",topic:"",figure:"",query:"",queryRaw:"",sort:"new"};
let F={...DEFAULT_FILTERS},filtered=[],shown=0,rndKeys=null;
function seg(id,vals,cur,set,label){const el=$(id);el.innerHTML="";vals.forEach(v=>{const b=document.createElement("button");b.textContent=label?label(v):v;b.setAttribute("aria-pressed",v===cur);b.onclick=()=>set(v);el.appendChild(b)})}
function fillSelect(el,vals,first,cur){el.innerHTML="";const o=document.createElement("option");o.value="";o.textContent=first;el.appendChild(o);vals.forEach(v=>{const p=document.createElement("option");p.value=v;p.textContent=v;el.appendChild(p)});el.value=cur||""}
function renderControls(){
  seg("fF",[ALL,...FORMULAS],F.formula,v=>{F.formula=v;applyFilters()},v=>v===ALL?v:"formuła "+v);
  seg("fL",[ALL,"podstawowy","rozszerzony"],F.level,v=>{F.level=v;applyFilters()});
  seg("fP",[ALL,"zamknięte","otwarte","dowód"],F.kind,v=>{F.kind=v;applyFilters()});
  seg("fT",[ALL,"łatwe","średnie","trudne"],F.diff,v=>{F.diff=v;applyFilters()});
  seg("fS",[ALL,"do zrobienia","zrobione"],F.status,v=>{F.status=v;savePrefs();applyFilters()});
  fillSelect($("fD"),SECTIONS,"wszystkie działy",F.section);fillSelect($("fM"),topicsOf(F.section),"wszystkie tematy",F.topic);
  $("fG").value=F.figure;$("q").value=F.queryRaw;$("sortS").value=F.sort}
function matches(t){return (F.formula===ALL||t.formulas.includes(F.formula))&&(F.level===ALL||t.level===F.level)&&(F.kind===ALL||t.kind===F.kind)&&(F.diff===ALL||t.difficulty===F.diff)&&(!F.section||t.section===F.section)&&(!F.topic||t.topic===F.topic)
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
  return '<article class="card'+(dn?" dn":"")+'" data-id="'+esc(t.id)+'"><header class="ch"><div><span class="nr">Zadanie '+esc(t.number)+'</span><span class="src">'+esc(t.sheet)+" · s. "+t.page+"</span>"+alsoHTML(t)+"</div>"
   +'<label class="chk"><input type="checkbox"'+(dn?" checked":"")+"> Zrobione</label></header>"
   +'<div class="bds"><span class="bd">'+esc(formulaLabel(t))+'</span><span class="bd">'+t.level+'</span><span class="bd">'+t.difficulty+'</span><span class="bd">'+t.kind+'</span><span class="bd">'+esc(t.section)+'</span><span class="bd">'+esc(t.topic)+'</span><span class="bd">'+t.points+" pkt</span></div>"
   +'<div class="d">'+questionHTML(t)+"</div>"+tabs.join("")+'<div class="foot">'+(EDIT.on?(()=>{const n=reportsOf(t.id).length;return(n?'<span class="etg rp">zgłoszenia: '+n+"</span>":"")+'<button class="lnk" data-edit="'+esc(t.id)+'">Edytuj</button>'})():"")+'<button class="lnk" data-report="'+esc(t.id)+'">Zgłoś błąd</button></div></article>'}
function showMore(){
  const sl=filtered.slice(shown,shown+PAGE_SIZE);
  if(!sl.length&&!shown){$("list").innerHTML='<div class="empty">Brak zadań dla tych filtrów.</div>'}
  else{const w=document.createElement("div");w.innerHTML=sl.map(cardHTML).join("");$("list").appendChild(w);typeset(w)}
  shown+=sl.length;const b=$("more");b.hidden=shown>=filtered.length;b.textContent="Pokaż więcej ("+Math.min(PAGE_SIZE,filtered.length-shown)+" z "+(filtered.length-shown)+" pozostałych)"}
function bindList(){
  $("more").onclick=showMore;
  $("list").addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open&&!d.dataset.t){d.dataset.t=1;typeset(d)}},true);
  $("list").addEventListener("change",e=>{if(e.target.type!=="checkbox")return;const c=e.target.closest(".card");setDone(c.dataset.id,e.target.checked);c.classList.toggle("dn",e.target.checked);updateProgress()});
  $("list").addEventListener("click",e=>{const b=e.target.closest("[data-report]");if(b)openReport(b.dataset.report);const ed=e.target.closest("[data-edit]");if(ed)openEditor(ed.dataset.edit)});
  let qt;$("q").addEventListener("input",e=>{clearTimeout(qt);const v=e.target.value;qt=setTimeout(()=>{F.query=plain(v);F.queryRaw=v;applyFilters()},220)});
  $("fD").onchange=e=>{F.section=e.target.value;F.topic="";applyFilters()};$("fM").onchange=e=>{F.topic=e.target.value;applyFilters()};$("fG").onchange=e=>{F.figure=e.target.value;applyFilters()};
  const so=$("sortS");SORTS.forEach(s=>{const o=document.createElement("option");o.value=s[0];o.textContent=s[1];so.appendChild(o)});so.onchange=e=>{F.sort=e.target.value;rndKeys=null;applyFilters()};
  $("rst").onclick=()=>{F={...DEFAULT_FILTERS};rndKeys=null;savePrefs();applyFilters()}}

/* =====================================================================
   6. ZGŁASZANIE BŁĘDÓW (Web3Forms + kopiowanie)
   ===================================================================== */
let reportTask=null;
function reportText(t,when){return["ZGŁOSZENIE BŁĘDU W ZADANIU","ID zadania: "+t.id,"Data zgłoszenia: "+(when||new Date().toISOString()),"Arkusz: "+t.sheet+" ("+t.level+")","Numer zadania: "+t.number,"Strona PDF arkusza: "+t.page,"Kategoria: "+$("rpCat").value,"Opis: "+($("rpDesc").value.trim()||"(brak opisu)"),"","Aktualna treść zadania (question):",t.question+(t.options?"\n"+["A","B","C","D"].map(k=>k+". "+t.options[k]).join("\n"):"")].join("\n")}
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
  const when=new Date().toISOString(),rec={task:t.id,date:when,cat:$("rpCat").value,desc:$("rpDesc").value.trim()};
  const payload={reported_at:when,access_key:WEB3FORMS_ACCESS_KEY,subject:"Zgłoszenie błędu: "+t.id,from_name:"Baza zadań maturalnych",task_id:t.id,sheet:t.sheet,task_number:t.number,pdf_page:t.page,category:$("rpCat").value,description:$("rpDesc").value.trim(),question:t.question,message:reportText(t,when)};
  try{const r=await fetch(WEB3FORMS_ENDPOINT_URL,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(payload)});
    const j=await r.json().catch(()=>({}));
    if(r.ok&&j.success!==false){setStatus("Dziękuję! Zgłoszenie zostało wysłane.","ok");$("rpDesc").value="";rememberReport(rec)}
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
   9. TRYB EDYTORA (tylko dla właściciela; bez kont i backendu)
      - włączanie: adres strony z ?edit=1 albo skrót Ctrl+Shift+E,
      - zmiany trzymane w pamięci (kopia robocza w localStorage tej przeglądarki),
      - eksport: plik fixes_NN.json w formacie fixes/ – zapisz go w fixes/,
        potem: python clean_tasks.py && python build_site.py i wypchnij na GitHuba.
   ===================================================================== */
const EDIT_KEY="cke_editor_draft_v1";
const EDIT_FIELDS=["formulas","section","topic","difficulty","type","points","question","options","answer","solution","has_figure"];
const EDIT_TYPES={abcd:"zamknięte A–D",pf:"prawda / fałsz",open:"otwarte",proof:"dowód"};
const EDIT_ANS_HINT={abcd:"jedna litera A–D",pf:"np. P, F, P",open:"sam goły wynik, np. $\\frac{3}{4}$ (bez komentarzy)",proof:"zostaw puste (dowód)"};
const EDIT_FILTERS=[["","wszystkie zadania"],["review","do sprawdzenia"],["nosol","brak rozwiązania"],["noans","brak odpowiedzi"],["changed","zmienione (niewyeksportowane)"],["rep","zgłoszone – otwarte"],["repall","zgłoszone – wszystkie"]];
const EDIT_SORTS=[["","sortuj: arkusze"],["repold","najstarsze zgłoszenia"],["repnew","najnowsze zgłoszenia"]];
const EDIT_META=(()=>{try{return JSON.parse($("editor-meta").textContent)||{}}catch(e){return{}}})();
const EDIT={on:false,open:false,cur:null,q:"",flt:"",lvl:"",sort:"",drafts:{},touched:new Set(),timer:null};
const deep=v=>v==null?v:JSON.parse(JSON.stringify(v));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const ORIG={};TASKS.forEach(t=>{const o={};EDIT_FIELDS.forEach(k=>o[k]=deep(t[k]));ORIG[t.id]=o});
const hasDiff=fx=>!!fx&&Object.keys(fx).some(k=>k!=="_note");
/* poprawka = tylko pola różne od wersji zbudowanej (+ opcjonalna notatka) */
function pruneFix(id,fx){const out={};
  EDIT_FIELDS.forEach(k=>{if(k in fx&&!same(fx[k],ORIG[id][k]))out[k]=deep(fx[k])});
  const note=String(fx._note||"").trim();if(note)out._note=note;
  return Object.keys(out).length?out:null}
function applyToTask(t){const fx=EDIT.drafts[t.id]||{};
  EDIT_FIELDS.forEach(k=>t[k]=deep(k in fx?fx[k]:ORIG[t.id][k]));t.kind=TYPE_LABEL[t.type]||t.type;t.search=taskSearch(t)}
function saveDrafts(){store.set(EDIT_KEY,JSON.stringify(EDIT.drafts))}
function loadDrafts(){let d={};try{d=JSON.parse(store.get(EDIT_KEY)||"{}")||{}}catch(e){}
  EDIT.drafts={};for(const id in d){if(!byId[id]||!d[id]||typeof d[id]!=="object")continue;const fx=pruneFix(id,d[id]);if(fx)EDIT.drafts[id]=fx}
  saveDrafts()}
const changedCount=()=>Object.values(EDIT.drafts).filter(hasDiff).length;
/* kontrole jak w clean_tasks.py (podzbiór), liczone na żywo */
function liveIssues(t){const w=[],typ=t.type,ans=String(t.answer||"").trim(),o=t.options;
  if(!String(t.question||"").trim())w.push("pusta treść zadania");
  if(!t.formulas||!t.formulas.length)w.push("zaznacz co najmniej jedną formułę");
  if(typ==="abcd"&&!/^[ABCD]$/.test(ans))w.push("odpowiedź w zadaniu A–D ma być jedną literą A–D");
  if(typ==="abcd"&&o&&["A","B","C","D"].some(k=>!String(o[k]||"").trim()))w.push("niekompletne opcje A–D");
  if(typ==="pf"&&!/^[PF](\s*,\s*[PF])*$/.test(ans))w.push("odpowiedź P/F ma mieć postać np. „P, F”");
  if(typ!=="proof"&&!ans)w.push("brak odpowiedzi (answer)");
  if(typ==="proof"&&ans)w.push("w dowodzie answer ma być puste");
  if(typ!=="proof"&&ans&&(ans.length>160||/Arkusz pokazowy|zdając|otrzymuje|punkt|zasad\w* oceniania|poprawn\w* metod|rozwiązanie poprawne/i.test(ans)))w.push("answer wygląda na komentarz z zasad oceniania – wpisz sam wynik");
  if(!String(t.solution||"").trim())w.push("brak rozwiązania (solution)");
  const texts=[t.question,t.answer,t.solution].concat(o?Object.values(o):[]).map(x=>String(x||""));
  if(texts.some(s=>(s.match(/(?<!\\)\$/g)||[]).length%2))w.push("nieparzysta liczba znaków $ (niedomknięty wzór)");
  else if(texts.some(s=>s.split(/(?<!\\)\$/).filter((x,i)=>i%2).some(m=>m.replace(/\\\{/g,"").split("{").length!==m.replace(/\\\}/g,"").split("}").length)))w.push("niezbalansowane nawiasy { } we wzorze");
  if((texts.join("\n").match(/\[\[FIG:[^\]]+\]\]/g)||[]).some(f=>!IMAGES[f.slice(6,-2)]))w.push("odwołanie do rysunku, którego nie ma na tej stronie – sprawdź id w images.json");
  if(typ!=="abcd"&&o)w.push("opcje A–D w zadaniu, które nie jest typu „zamknięte A–D”");
  return w}
/* ZGŁOSZENIA BŁĘDÓW w edytorze.
   Strona nie ma backendu: Web3Forms wysyła zgłoszenia tylko e-mailem. Do edytora trafiają więc:
   - automatycznie: zgłoszenia wysłane z tej przeglądarki,
   - przez import: wklejony tekst e-maili Web3Forms / „Kopiuj tekst zgłoszenia” albo plik JSON z eksportu.
   Zapis: localStorage tej przeglądarki (nie trafia do repozytorium ani na stronę). */
const REPORTS_KEY="cke_reports_v1";
function readReports(){try{const a=JSON.parse(store.get(REPORTS_KEY)||"[]");return Array.isArray(a)?a.filter(r=>r&&typeof r.task==="string"):[]}catch(e){return[]}}
function writeReports(a){store.set(REPORTS_KEY,JSON.stringify(a))}
const repKey=r=>r.task+"|"+(r.approx?"":String(r.date||"").slice(0,16))+"|"+String(r.desc||"").trim().slice(0,200);
function addReports(list){const a=readReports(),keys=new Set(a.map(repKey));let n=0;
  list.forEach(r=>{const x={rid:r.rid||("r"+Date.now().toString(36)+Math.random().toString(36).slice(2,7)),task:String(r.task),date:r.date||new Date().toISOString(),approx:!!r.approx,cat:String(r.cat||""),desc:String(r.desc||""),status:r.status==="done"?"done":"open"};
    if(keys.has(repKey(x)))return;keys.add(repKey(x));a.push(x);n++});
  writeReports(a);return n}
function rememberReport(rec){try{addReports([rec]);updEditCount()}catch(e){}}
const reportsOf=(id,all)=>readReports().filter(r=>r.task===id&&(all||r.status!=="done")).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
function fmtDate(d){const x=new Date(d);return isNaN(x)?String(d||"?"):x.toLocaleString("pl-PL",{dateStyle:"short",timeStyle:"short"})}
function normDate(s){s=String(s||"").trim();let m=s.match(/^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/);
  if(m){const d=new Date(m[1].replace(" ","T"));return isNaN(d)?null:d.toISOString()}
  m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/);
  if(m){const d=new Date(+m[3],m[2]-1,+m[1],+(m[4]||0),+(m[5]||0));return isNaN(d)?null:d.toISOString()}return null}
/* tekst wklejony z e-maili: każdy blok zaczyna się od „ZGŁOSZENIE BŁĘDU W ZADANIU” */
function parseReports(text){text=String(text||"").trim();if(!text)return{list:[],bad:0};
  if(/^[\[{]/.test(text)){try{let j=JSON.parse(text);if(!Array.isArray(j))j=j.reports||[j];
    return{list:j.filter(r=>r&&(r.task||r.task_id)).map(r=>({task:r.task||r.task_id,date:normDate(r.date||r.reported_at)||new Date().toISOString(),approx:!!r.approx||!normDate(r.date||r.reported_at),cat:r.cat||r.category||"",desc:r.desc||r.description||"",status:r.status})),bad:0}}catch(e){}}
  const list=[];let bad=0;
  text.split(/ZGŁOSZENIE BŁĘDU W ZADANIU/i).slice(1).forEach(b=>{
    const g=re=>{const m=b.match(re);return m?m[1].trim():""};
    const id=g(/ID zadania:\s*(\S+)/i);if(!byId[id]){bad++;return}
    const d=normDate(g(/Data zgłoszenia:\s*([^\n]+)/i));
    list.push({task:id,date:d||new Date().toISOString(),approx:!d,cat:g(/Kategoria:\s*([^\n]*?)(?=\s+Opis:|\n|$)/i),desc:g(/Opis:\s*([\s\S]*?)(?=\n\s*\n|\s*Aktualna treść|$)/i).replace(/^\(brak opisu\)$/,"")})});
  return{list,bad}}
function setReportStatus(rid,st){const a=readReports();a.forEach(r=>{if(r.rid===rid)r.status=st});writeReports(a)}
function deleteReport(rid){writeReports(readReports().filter(r=>r.rid!==rid))}
function reportsBlock(id){const all=reportsOf(id,true);if(!all.length)return"";
  return '<div class="erep"><div class="eph">Zgłoszenia błędów · otwarte: '+all.filter(r=>r.status!=="done").length+" / wszystkie: "+all.length+"</div>"
   +all.map(r=>'<div class="erp'+(r.status==="done"?" dn":"")+'"><div class="erh"><b>'+esc(fmtDate(r.date))+(r.approx?' <span title="Data importu – w tekście nie było daty zgłoszenia">(≈)</span>':"")+"</b> · "+esc(r.cat||"bez kategorii")
     +'<span class="esp"></span><button class="lnk" data-rst="'+esc(r.rid)+'" data-to="'+(r.status==="done"?"open":"done")+'">'+(r.status==="done"?"Otwórz ponownie":"Oznacz jako załatwione")+'</button><button class="lnk" data-rdel="'+esc(r.rid)+'">Usuń</button></div>'
     +'<div class="erd">'+(r.desc?esc(r.desc):'<span class="muted">(brak opisu)</span>')+"</div></div>").join("")+"</div>"}
function reportsPanel(){const a=readReports(),open=a.filter(r=>r.status!=="done").length;
  return '<div class="ef epanel"><h3>Zgłoszenia błędów</h3><p class="einfo">W tej przeglądarce: '+a.length+" zgłoszeń, w tym otwartych: "+open+'. Zgłoszenia wysłane z tej przeglądarki pojawiają się tu same. Zgłoszenia innych osób przychodzą tylko e-mailem (Web3Forms), bo strona nie ma serwera. Wklej treść jednego lub wielu takich e-maili poniżej: każde zgłoszenie zaczyna się od „ZGŁOSZENIE BŁĘDU W ZADANIU”. Starsze zgłoszenia bez linii „Data zgłoszenia” dostaną datę importu (≈).</p>'
   +'<label for="eRepTxt">Tekst e-maili ze zgłoszeniami albo JSON z eksportu</label><textarea id="eRepTxt" rows="10" spellcheck="false"></textarea>'
   +'<div class="btns"><button class="pri" id="eRepImp">Importuj</button><label class="filebtn">Wczytaj plik JSON<input type="file" id="eRepFile" accept=".json,application/json" hidden></label><button id="eRepExp">Eksportuj zgłoszenia (JSON)</button><button id="eRepShow">Pokaż zgłoszone (od najstarszych)</button></div>'
   +'<p class="einfo">Plik z eksportu służy do kopii zapasowej lub przeniesienia na inny komputer. Nie wrzucaj go do repozytorium, bo opisy zgłoszeń stałyby się publiczne.</p></div>'}
function showReportsView(){EDIT.flt="rep";EDIT.sort="repold";$("eFlt").value="rep";$("eSort").value="repold";EDIT.q="";$("eSearch").value="";renderEList()}
function importReports(text){const {list,bad}=parseReports(text);const n=addReports(list);
  eStatus("Zaimportowano "+n+" nowych zgłoszeń"+(list.length-n?", pominięto duplikaty: "+(list.length-n):"")+(bad?", nierozpoznane id zadania: "+bad:"")+".",n?"ok":"er");
  if(n)showReportsView();updEditCount()}
function editMatch(t){
  if(EDIT.lvl&&t.level!==EDIT.lvl)return false;
  if(EDIT.flt==="review"&&!((t.review&&t.review.length)||liveIssues(t).length))return false;
  if(EDIT.flt==="nosol"&&String(t.solution||"").trim())return false;
  if(EDIT.flt==="noans"&&(t.type==="proof"||String(t.answer||"").trim()))return false;
  if(EDIT.flt==="changed"&&!hasDiff(EDIT.drafts[t.id]))return false;
  if((EDIT.flt==="rep"||EDIT.flt==="repall")&&!(t._rep&&(EDIT.flt==="repall"?t._rep.all:t._rep.open)))return false;
  const q=EDIT.q.trim().toLowerCase();if(!q)return true;
  const hay=(t.id+" "+t.sheet+" "+formulaLabel(t)+" "+t.level+" zad. "+t.number+" "+t.search).toLowerCase();
  return q.split(/\s+/).every(w=>hay.includes(w)||hay.includes(plain(w)))}
function editorShell(){
  const opt=(a,cur)=>a.map(x=>'<option value="'+esc(x[0])+'"'+(x[0]===cur?" selected":"")+">"+esc(x[1])+"</option>").join("");
  const nn=String(EDIT_META.next_fix||1).padStart(2,"0");
  return '<div class="ehd"><b>Edytor zadań</b><span class="ecn" id="eCnt"></span><span class="esp"></span>'
   +'<label class="enn" title="Numer pliku – większy niż istniejące w fixes/, żeby nadpisywał wcześniejsze poprawki">fixes_<input type="text" id="eNN" value="'+nn+'" inputmode="numeric" maxlength="3">.json</label>'
   +'<button id="eRep">Zgłoszenia</button><button class="pri" id="eExp">Eksportuj plik</button><button id="eCopy">Kopiuj JSON</button><button id="eClr">Wyczyść zmiany</button><button id="eClose">Zamknij (Esc)</button>'
   +'<span class="est" id="eSt" role="status"></span></div>'
   +'<div class="ebody"><aside class="eside"><input type="search" id="eSearch" placeholder="ID, treść, arkusz (np. maj 2024 rozszerzony 7)…" aria-label="Szukaj zadań do edycji">'
   +'<div class="erow"><select id="eFlt" aria-label="Filtr">'+opt(EDIT_FILTERS,EDIT.flt)+'</select><select id="eLvl" aria-label="Poziom">'+opt([["","oba poziomy"],["podstawowy","podstawowy"],["rozszerzony","rozszerzony"]],EDIT.lvl)+'</select></div>'
   +'<select id="eSort" aria-label="Sortowanie">'+opt(EDIT_SORTS,EDIT.sort)+"</select>"
   +'<div class="ecn" id="eNum"></div><div class="elist" id="eList"></div></aside>'
   +'<section class="emain" id="eMain"><div class="empty">Wybierz zadanie z listy.</div></section></div>'
   +'<datalist id="efSecL">'+SECTIONS.map(s=>'<option value="'+esc(s)+'">').join("")+'</datalist><datalist id="efTopL">'+topicsOf("").map(s=>'<option value="'+esc(s)+'">').join("")+"</datalist>"}
function renderEList(){
  /* zgłoszenia per zadanie: liczba otwartych/wszystkich, najstarsza i najnowsza data (otwartych, a gdy brak – wszystkich) */
  const rep={};readReports().forEach(r=>{const x=rep[r.task]||(rep[r.task]={open:0,all:0,od:[],ad:[]});x.all++;x.ad.push(r.date);if(r.status!=="done"){x.open++;x.od.push(r.date)}});
  TASKS.forEach(t=>{const x=rep[t.id];if(!x){t._rep=null;return}const d=(x.od.length?x.od:x.ad).slice().sort();t._rep={open:x.open,all:x.all,first:d[0],last:d[d.length-1]}});
  const base=(a,b)=>a.level.localeCompare(b.level)||b.sheetKey-a.sheetKey||a.numKey-b.numKey;
  const rk=(t,k)=>t._rep&&(EDIT.flt==="repall"||t._rep.open)?t._rep[k]:null;
  const cmp=EDIT.sort==="repold"?(a,b)=>{const x=rk(a,"first"),y=rk(b,"first");return x&&y?String(x).localeCompare(String(y))||base(a,b):x?-1:y?1:base(a,b)}
    :EDIT.sort==="repnew"?(a,b)=>{const x=rk(a,"last"),y=rk(b,"last");return x&&y?String(y).localeCompare(String(x))||base(a,b):x?-1:y?1:base(a,b)}:base;
  const res=TASKS.filter(editMatch).sort(cmp),max=200;
  EDIT.list=res;
  $("eNum").textContent="Wyniki: "+res.length+(res.length>max?" (pokazano "+max+" – zawęź wyszukiwanie)":"");
  $("eList").innerHTML=res.slice(0,max).map(t=>{const tags=[];
    if(hasDiff(EDIT.drafts[t.id]))tags.push('<span class="etg ch">zmienione</span>');
    if(t._rep&&t._rep.open)tags.push('<span class="etg rp" title="Najstarsze otwarte zgłoszenie">zgłoszenia: '+t._rep.open+" · od "+esc(fmtDate(t._rep.first))+"</span>");
    else if(t._rep)tags.push('<span class="etg ok">zgłoszenia załatwione</span>');
    if((t.review&&t.review.length)||liveIssues(t).length)tags.push('<span class="etg">do sprawdzenia</span>');
    return '<button class="eit" data-eid="'+esc(t.id)+'"'+(t.id===EDIT.cur?' aria-current="true"':"")+'><span class="eid">'+esc(t.id)+"</span><b>"+esc(t.sheet)+" · zad. "+esc(t.number)+"</b>"+tags.join("")
     +'<span class="etx">'+esc(plain(t.question).slice(0,110))+"</span></button>"}).join("")||'<div class="empty">Brak wyników.</div>';
  updEditCount()}
function updEditCount(){const n=changedCount(),r=EDIT.on?readReports().filter(x=>x.status!=="done").length:0;
  if($("eCnt"))$("eCnt").textContent="zmienione zadania: "+n;if($("eRep"))$("eRep").textContent="Zgłoszenia"+(r?" ("+r+")":"");
  const f=$("edFab");if(f){f.hidden=!EDIT.on||EDIT.open;f.textContent="✎ Edytor"+(n?" · "+n+" zmian":"")+(r?" · "+r+" zgłoszeń":"")}}
function eStatus(msg,cls){const s=$("eSt");if(s){s.textContent=msg||"";s.className="est "+(cls||"")}}
function formHTML(t){
  const lab=(l,h,cls)=>'<div'+(cls?' class="'+cls+'"':"")+"><label>"+l+"</label>"+h+"</div>";
  const sel=(id,vals,cur,names)=>'<select id="'+id+'">'+vals.map(v=>'<option value="'+v+'"'+(v===cur?" selected":"")+">"+esc(names?names[v]:v)+"</option>").join("")+"</select>";
  const ov=k=>esc(t.options&&t.options[k]!=null?t.options[k]:"");
  const multi=EDIT.list&&EDIT.list.length>1;
  const fx=EDIT.drafts[t.id]||{};
  const single=(EDIT_META.single_ids||[]).includes(t.id);
  return '<div class="ef"><div class="einfo"><b>'+esc(t.id)+"</b><br>"+esc(t.sheet)+" · "+esc(t.level)+" · zad. "+esc(t.number)+" · strona PDF "+t.page+"</div>"
   +(single?'<div class="ewarn"><div>Uwaga: to zadanie ma też plik fixes/'+esc(t.id)+'.json, który jest czytany po fixes_NN.json i nadpisze te same pola – popraw je raczej tam.</div></div>':"")
   +'<div id="efR">'+reportsBlock(t.id)+"</div>"
   +'<div class="ewarn" id="efW"></div>'
   +'<div class="egrid">'+lab("Dział",'<input type="text" id="efSec" list="efSecL" value="'+esc(t.section)+'">')+lab("Temat",'<input type="text" id="efTop" list="efTopL" value="'+esc(t.topic)+'">')
   +lab("Trudność",sel("efDif",["łatwe","średnie","trudne"],t.difficulty))+lab("Typ",sel("efTyp",["abcd","pf","open","proof"],t.type,EDIT_TYPES))
   +lab("Formuła",'<div class="efchk">'+FORMULAS.map(f=>'<label><input type="checkbox" id="efFor'+f+'"'+(t.formulas.includes(f)?" checked":"")+"> "+f+"</label>").join("")+"</div>")+lab("Punkty",'<input id="efPts" type="number" min="0" max="10" value="'+esc(t.points)+'">')+"</div>"
   +lab("Treść (question) – wzory w $…$, rysunek: [[FIG:id]]",'<textarea id="efQ" rows="7" spellcheck="false">'+esc(t.question||"")+"</textarea>")
   +'<div class="eopts" id="efOpts">'+["A","B","C","D"].map(k=>lab("Opcja "+k,'<input type="text" id="efO'+k+'" value="'+ov(k)+'" spellcheck="false">')).join("")+"</div>"
   +lab('Odpowiedź (answer) – <span id="efAH"></span>','<input type="text" id="efA" value="'+esc(t.answer||"")+'" spellcheck="false">')
   +lab("Rozwiązanie (solution) – nowa linia = nowy akapit",'<textarea id="efS" rows="9" spellcheck="false">'+esc(t.solution||"")+"</textarea>")
   +lab("Notatka do poprawki (_note, nie trafia na stronę)",'<input type="text" id="efN" value="'+esc(fx._note||"")+'">')
   +'<div class="btns"><button id="efRev">Cofnij zmiany tego zadania</button>'+(multi?'<button id="efPrevT">← Poprzednie</button><button id="efNextT">Następne →</button>':"")+'<span class="ecn" id="efDiff"></span></div></div>'
   +'<div class="eprev"><div class="eph">Podgląd na żywo</div><div class="card" id="efPrev"></div></div>'}
function formVals(id){
  const o=ORIG[id],g=k=>$(k).value,keep=(v,ov)=>typeof ov==="string"&&v.trim()===ov.trim()?ov:v;
  const opts={A:g("efOA"),B:g("efOB"),C:g("efOC"),D:g("efOD")};
  let options=["A","B","C","D"].some(k=>opts[k].trim())?opts:null;
  if(options&&o.options)["A","B","C","D"].forEach(k=>options[k]=keep(options[k],o.options[k]==null?"":String(o.options[k])));
  const v={formulas:FORMULAS.filter(f=>$("efFor"+f).checked).sort(),section:keep(g("efSec"),o.section),topic:keep(g("efTop"),o.topic),difficulty:g("efDif"),type:g("efTyp"),
    points:Number.isFinite(parseInt(g("efPts")))?parseInt(g("efPts")):o.points,question:keep(g("efQ"),o.question||""),options,
    answer:keep(g("efA").trim(),o.answer||""),solution:keep(g("efS"),o.solution||"")};
  if(v.question===(o.question||""))v.question=o.question;if(v.answer===(o.answer||""))v.answer=o.answer;if(v.solution===(o.solution||""))v.solution=o.solution;
  v.has_figure=same(v.question,o.question)?o.has_figure:/\[\[FIG:[^\]]+\]\]/.test(v.question);
  v._note=g("efN");return v}
function renderPreview(t){
  const el=$("efPrev");if(!el)return;if(window.MathJax&&MathJax.typesetClear)MathJax.typesetClear([el]);
  el.innerHTML='<div class="bds" style="margin:0"><span class="bd">'+esc(formulaLabel(t))+'</span><span class="bd">'+esc(t.level)+'</span><span class="bd">'+esc(t.difficulty)+'</span><span class="bd">'+esc(t.kind)+'</span><span class="bd">'+esc(t.section)+'</span><span class="bd">'+esc(t.topic)+'</span><span class="bd">'+esc(t.points)+" pkt</span></div>"
   +'<div class="d">'+questionHTML(t)+"</div>"+(t.type==="proof"?"":'<div class="eph">Wynik</div><div class="ans">'+answerHTML(t)+"</div>")+'<div class="eph" style="margin-top:12px">Rozwiązanie</div><div class="ans">'+solutionHTML(t)+"</div>";
  typeset(el)}
function refreshForm(){const t=byId[EDIT.cur];if(!t)return;
  $("efAH").textContent=EDIT_ANS_HINT[t.type]||"";$("efOpts").classList.toggle("dim",t.type!=="abcd");
  const w=liveIssues(t);$("efW").innerHTML=w.length?w.map(x=>"<div>"+esc(x)+"</div>").join(""):'<div class="ok">Brak wykrytych problemów.</div>';
  const fx=EDIT.drafts[t.id];$("efDiff").textContent=hasDiff(fx)?"zmienione pola: "+Object.keys(fx).filter(k=>k!=="_note").join(", "):"bez zmian";
  renderPreview(t)}
function selectTask(id){if(!byId[id])return;EDIT.cur=id;$("eMain").innerHTML=formHTML(byId[id]);$("eMain").scrollTop=0;refreshForm();
  document.querySelectorAll("#eList .eit").forEach(b=>b.toggleAttribute("aria-current",b.dataset.eid===id))}
function onFormInput(){clearTimeout(EDIT.timer);EDIT.timer=setTimeout(()=>{const id=EDIT.cur;if(!id||!$("efQ"))return;
  const fx=pruneFix(id,formVals(id));if(fx)EDIT.drafts[id]=fx;else delete EDIT.drafts[id];
  applyToTask(byId[id]);EDIT.touched.add(id);saveDrafts();refreshForm();
  const b=document.querySelector('#eList .eit[data-eid="'+CSS.escape(id)+'"]');
  if(b){const has=!!b.querySelector(".etg.ch"),now=hasDiff(EDIT.drafts[id]);if(has!==now){const tg=document.createElement("span");tg.className="etg ch";tg.textContent="zmienione";if(now)b.querySelector("b").after(tg);else b.querySelector(".etg.ch").remove()}}
  updEditCount()},250)}
function exportData(){const out={};TASKS.forEach(t=>{const fx=EDIT.drafts[t.id];if(hasDiff(fx))out[t.id]=fx});return out}
function exportName(){const v=$("eNN").value.trim();if(!/^\d{1,3}$/.test(v))return null;return "fixes_"+v.padStart(2,"0")+".json"}
function exportFile(){const data=exportData(),n=Object.keys(data).length;if(!n){eStatus("Brak zmian do eksportu.","er");return}
  const name=exportName();if(!name){eStatus("Podaj numer pliku, np. "+String(EDIT_META.next_fix||11).padStart(2,"0")+".","er");$("eNN").focus();return}
  const blob=new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"}),a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  eStatus("Pobrano "+name+" ("+n+" "+plural(n)+"). Zapisz go w fixes/ i uruchom clean_tasks.py + build_site.py.","ok")}
async function exportCopy(){const data=exportData(),n=Object.keys(data).length;if(!n){eStatus("Brak zmian do eksportu.","er");return}
  try{await navigator.clipboard.writeText(JSON.stringify(data,null,2)+"\n");eStatus("Skopiowano JSON ("+n+" "+plural(n)+").","ok")}catch(e){eStatus("Nie udało się skopiować – użyj „Eksportuj plik”.","er")}}
function clearDrafts(){const n=changedCount();if(!Object.keys(EDIT.drafts).length){eStatus("Brak zmian.");return}
  if(!confirm("Usunąć wszystkie niewyeksportowane zmiany ("+n+" "+plural(n)+")?"))return;
  const ids=Object.keys(EDIT.drafts);EDIT.drafts={};saveDrafts();ids.forEach(id=>{applyToTask(byId[id]);EDIT.touched.add(id)});
  renderEList();if(EDIT.cur)selectTask(EDIT.cur);eStatus("Wyczyszczono zmiany.","ok")}
function bindEditorShell(){
  $("eSearch").addEventListener("input",e=>{clearTimeout(EDIT.st);EDIT.st=setTimeout(()=>{EDIT.q=e.target.value;renderEList()},200)});
  $("eFlt").onchange=e=>{EDIT.flt=e.target.value;renderEList()};$("eSort").onchange=e=>{EDIT.sort=e.target.value;renderEList()};
  $("eRep").onclick=()=>{EDIT.cur=null;$("eMain").innerHTML=reportsPanel();document.querySelectorAll("#eList .eit[aria-current]").forEach(b=>b.removeAttribute("aria-current"))};$("eLvl").onchange=e=>{EDIT.lvl=e.target.value;renderEList()};
  $("eList").addEventListener("click",e=>{const b=e.target.closest("[data-eid]");if(b)selectTask(b.dataset.eid)});
  $("eExp").onclick=exportFile;$("eCopy").onclick=exportCopy;$("eClr").onclick=clearDrafts;$("eClose").onclick=closeEditor;
  $("eMain").addEventListener("input",onFormInput);$("eMain").addEventListener("change",onFormInput);
  $("eMain").addEventListener("change",e=>{if(e.target.id!=="eRepFile"||!e.target.files[0])return;const f=e.target.files[0];e.target.value="";f.text().then(importReports).catch(()=>eStatus("Nie udało się odczytać pliku.","er"))});
  $("eMain").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.id==="eRepImp"){importReports($("eRepTxt").value);return}
    if(b.id==="eRepShow"){showReportsView();return}
    if(b.id==="eRepExp"){const a=readReports();if(!a.length){eStatus("Brak zgłoszeń do eksportu.","er");return}
      const blob=new Blob([JSON.stringify({exported:new Date().toISOString(),reports:a},null,2)+"\n"],{type:"application/json"}),l=document.createElement("a");
      l.href=URL.createObjectURL(blob);l.download="zgloszenia_"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),2000);eStatus("Pobrano plik ze zgłoszeniami ("+a.length+").","ok");return}
    if(b.dataset.rst||b.dataset.rdel){if(b.dataset.rdel&&!confirm("Usunąć to zgłoszenie?"))return;
      b.dataset.rdel?deleteReport(b.dataset.rdel):setReportStatus(b.dataset.rst,b.dataset.to);
      if(EDIT.cur)$("efR").innerHTML=reportsBlock(EDIT.cur);renderEList();return}
    if(!EDIT.cur)return;
    if(b.id==="efRev"){delete EDIT.drafts[EDIT.cur];saveDrafts();applyToTask(byId[EDIT.cur]);EDIT.touched.add(EDIT.cur);selectTask(EDIT.cur);renderEList();eStatus("Przywrócono wersję z bazy.","ok")}
    if(b.id==="efPrevT"||b.id==="efNextT"){const L=EDIT.list||[],i=L.findIndex(t=>t.id===EDIT.cur),j=i<0?0:(i+(b.id==="efNextT"?1:-1)+L.length)%L.length;if(L[j]){selectTask(L[j].id);const it=document.querySelector('#eList .eit[data-eid="'+CSS.escape(L[j].id)+'"]');if(it)it.scrollIntoView({block:"nearest"})}}})}
function enableEdit(render){if(EDIT.on)return;EDIT.on=true;loadDrafts();Object.keys(EDIT.drafts).forEach(id=>applyToTask(byId[id]));
  document.documentElement.classList.add("editing");updEditCount();if(render)applyFilters()}
function openEditor(id){enableEdit(true);const ed=$("edt");
  if(!ed.dataset.ready){ed.innerHTML=editorShell();ed.dataset.ready=1;bindEditorShell()}
  ed.hidden=false;EDIT.open=true;document.body.style.overflow="hidden";
  if(id){EDIT.q=id;$("eSearch").value=id;EDIT.flt="";$("eFlt").value=""}
  renderEList();if(id)selectTask(id);else if(!EDIT.cur)$("eSearch").focus();updEditCount()}
function closeEditor(){$("edt").hidden=true;EDIT.open=false;if($("study").hidden)document.body.style.overflow="";updEditCount();
  /* odśwież karty zmienionych zadań widoczne na liście */
  document.querySelectorAll("#list .card").forEach(c=>{if(!EDIT.touched.has(c.dataset.id))return;const w=document.createElement("div");w.innerHTML=cardHTML(byId[c.dataset.id]);const n=w.firstChild;c.replaceWith(n);typeset(n)});
  EDIT.touched.clear()}
function initEditor(){
  $("edFab").onclick=()=>openEditor();
  document.addEventListener("keydown",e=>{
    if(e.ctrlKey&&e.shiftKey&&!e.altKey&&(e.code==="KeyE"||String(e.key).toLowerCase()==="e")){e.preventDefault();EDIT.open?closeEditor():openEditor();return}
    if(e.key==="Escape"&&EDIT.open&&$("rpBg").hidden)closeEditor()});
  try{if(new URLSearchParams(location.search).get("edit")==="1")enableEdit(false)}catch(e){}}

/* =====================================================================
   10. START
   ===================================================================== */
$("tot").textContent=TASKS.length+" zadań";
loadDone();loadPrefs();bindList();bindDone();bindReport();bindStudy();bindToTop();initEditor();applyFilters();initRemote();

