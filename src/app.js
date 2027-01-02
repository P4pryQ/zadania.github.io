"use strict";
/* =====================================================================
   1. KONFIGURACJA  (tu uzupełniasz dane Web3Forms)
   ===================================================================== */
const WEB3FORMS_ENDPOINT_URL = "https://api.web3forms.com/submit"; // <- adres Web3Forms
const WEB3FORMS_ACCESS_KEY   = "f53dbade-cec1-44c1-8424-9a062cfa5afc"; // <- klucz dostępu Web3Forms
const PAGE_SIZE = 24;
const DONE_KEY = "cke_done_tasks_v1";          // localStorage: tablica id zrobionych zadań
const LEGACY_DONE_KEYS = ["matura_done_v1"];   // stare klucze – przenoszone jednorazowo do DONE_KEY
const PREFS_KEY = "cke_done_prefs_v1";         // dawny klucz w localStorage (filtr „Status”) – tylko do usunięcia
const FILT_KEY = "cke_filters_v1";             // sessionStorage: filtry listy – zostają po odświeżeniu, znikają po zamknięciu strony
const RES_KEY = "cke_results_v1";              // localStorage: {id: {ok:1|0, n:liczba prób, t:czas}} – ostatni wynik w nauce/arkuszu
const EXAM_KEY = "cke_exam_v1";                // localStorage: rozpoczęty arkusz na czas (odpowiedzi, start, czas)
const START_KEY = "cke_start_v1";              // sessionStorage: wybory w oknach „Ucz się” i „Rozwiąż arkusz”
const HIST_KEY = "cke_exam_hist_v1";           // localStorage: historia ukończonych arkuszy (kopie stanu arkusza z wynikiem)
const PASS_PCT = 30;
const AI_URL = location.hostname==="localhost"&&/[?&]ai=local\b/.test(location.search)?"http://localhost:8787":"https://matura-ai.matura-ai.workers.dev";   // ocena AI i synchronizacja (folder ai-worker/); ?ai=local – test z `wrangler dev`
const AI_DEV_KEY = "cke_ai_device_v1";         // dawny identyfikator urządzenia (limity ocen AI) – tylko do usunięcia
const AI_OK_KEY = "cke_ai_zasady_v1";          // localStorage: zaakceptowane zasady oceny AI (AI_OK_VER); po istotnej zmianie zasad zwiększ AI_OK_VER
const AI_OK_VER = 1;
const SET_KEY = "cke_ustawienia_v1";           // localStorage: ustawienia (sekcja 9b4)
const SET_DEF = {doneS:false,doneX:false,empty:true,undone:false,near:true,sol:true,pv:true,min:180,clock:true,ai:true,goal:0,cd:"pp",app:true,theme:"auto",font:100};   // min – czas arkusza w minutach (na egzaminie 3 h)
const SET_OPT = {min:[180,210,240],goal:[0,5,10,20,30],cd:["pp","pr","off"],theme:["auto","light","dark"],font:[100,112,125]};
/* nieznane lub uszkodzone wartości -> domyślne */
function readSet(txt){let p={};try{p=JSON.parse(txt)||{}}catch(e){}return Object.fromEntries(Object.keys(SET_DEF).map(k=>[k,(SET_OPT[k]?SET_OPT[k].includes(p[k]):typeof p[k]==="boolean")?p[k]:SET_DEF[k]]))}
const SET = readSet((()=>{try{return localStorage.getItem(SET_KEY)}catch(e){return null}})());
const REPORT_CATEGORIES = ["Błędny wzór / potęga / ułamek","Błędna odpowiedź lub rozwiązanie","Śmieci z PDF-a / formatowanie","Zły dział lub brak rysunku","Inne"];
const TYPE_LABEL = {abcd:"zamknięte",pf:"zamknięte",open:"otwarte",proof:"dowód"};
const SORTS = [["new","Arkusze: od najnowszych"],["old","Arkusze: od najstarszych"],["easy","Trudność: od łatwych"],["hard","Trudność: od trudnych"],["ptsd","Punkty: od największej liczby"],["ptsa","Punkty: od najmniejszej liczby"],["dz","Dział (A–Z)"],["rnd","Losowo"]];
const MATH_BUTTONS = [["a/b","()/()",5],["x²","^2",0],["xⁿ","^()",1],["√","√()",1],["π","π",0],["sin","sin()",1],["cos","cos()",1],["tg","tg()",1],["log","log()",1],["≤","≤",0],["≥","≥",0],["∞","∞",0],["∈","∈",0],["∪","∪",0],["±","±",0],["( )","()",1],["|x|","||",1]];
const JUNK_LINES = [/^brudnopis$/i,/nie podlega ocenie/i,/^matematyka$/i,/^poziom (podstawowy|rozszerzony)$/i,/^formuła 2023$/i,/^egzamin maturalny/i,/^strona \d+ z \d+/i,/^mmap-/i,/więcej arkuszy/i,/rozporządzenie ministra/i];

/* =====================================================================
   2. DANE  (czytane z <script id="tasks-data"> – pola: question, answer, solution)
   ===================================================================== */
const TASKS = JSON.parse(document.getElementById("tasks-data").textContent);
/* ZADANIA PRYWATNE: plik wczytany przez użytkownika na tym urządzeniu (sekcja 9b), tylko w localStorage tej przeglądarki. Od tego miejsca
   działają jak zwykłe zadania (t.pryw===true), ale bez zgłaszania błędów i edytora. Treść wychodzi z przeglądarki tylko przy ocenie AI (po akceptacji jej zasad).
   Nigdy nie dodawaj takich zadań do plików repozytorium – jest publiczne. */
const PRYW_KEY = "cke_prywatne_v1";
/* poprawne zadania z pliku (pola jak w tasks.json, bez rysunków); id zaczyna się od „pryw-” */
function prywTasks(txt){let d;try{d=JSON.parse(txt)}catch(e){return[]}
  const str=x=>typeof x==="string",ids=new Set();
  return(d&&Array.isArray(d.zadania)?d.zadania:[]).filter(t=>{
    const ok=t&&str(t.id)&&/^pryw-[\w.-]{1,100}$/.test(t.id)&&!ids.has(t.id)&&["podstawowy","rozszerzony"].includes(t.level)&&["abcd","pf","open","proof"].includes(t.type)&&["łatwe","średnie","trudne"].includes(t.difficulty)
      &&["sheet","number","section","topic","question","answer","solution"].every(k=>str(t[k]))&&t.points>0&&Number.isInteger(t.points)&&Number.isInteger(t.page)&&(t.type!=="abcd"||!!t.options&&["A","B","C","D"].every(k=>str(t.options[k])));
    if(ok)ids.add(t.id);return ok})
    .map(t=>({id:t.id,level:t.level,type:t.type,difficulty:t.difficulty,sheet:t.sheet,number:t.number,section:t.section,topic:t.topic,question:t.question,answer:t.answer,solution:t.solution,points:t.points,page:t.page,...(t.lz>0&&t.lz<100?{lz:t.lz}:{}),
      options:t.type==="abcd"?t.options:null,formulas:["2023"],skills:Array.isArray(t.skills)?t.skills.filter(str):[],also:[],review:[],has_figure:false,pryw:true}))}
TASKS.push(...prywTasks((()=>{try{return localStorage.getItem(PRYW_KEY)}catch(e){return null}})()));
const IMAGES = JSON.parse(document.getElementById("images-data").textContent);
const MONTHS = {Marzec:3,"Kwiecień":4,Maj:5,Czerwiec:6,Lipiec:7,"Sierpień":8,"Wrzesień":9,"Grudzień":12};
const DIFF_RANK = {"łatwe":0,"średnie":1,"trudne":2};
const $ = id => document.getElementById(id);
const byId = {};
TASKS.forEach((t,i)=>{ t.i=i; byId[t.id]=t; t.kind=TYPE_LABEL[t.type];
  if(!Array.isArray(t.formulas))t.formulas=[String(t.formula||"2023")];delete t.formula;t.also=t.also||[];

  const m=t.sheet.match(/^(\S+) (\d{4})/); t.sheetKey=m?(+m[2])*100+(MONTHS[m[1]]||0):202300;
  const p=t.number.split("."); t.numKey=(+p[0])*100+(+p[1]||0); });
/* ZADANIA UŁOŻONE PRZEZ AI (zadania_ai.json): świadomie poza TASKS, więc nie ma ich na liście, w filtrach, licznikach, losowaniu „Ucz się”,
   arkuszach ani powtórce. Widać je tylko w „Podobnych zadaniach” (similarTo) i w edytorze, zawsze z informacją aiNote.
   Wyjątek: zadania zatwierdzone przez właściciela (t.stan==="glowna") trafiają do TASKS jak zwykłe, ale nie do arkuszy, także losowych. */
const AI_ALL = JSON.parse(document.getElementById("ai-tasks-data").textContent), AI_TASKS = AI_ALL.filter(t=>t.stan!=="glowna"), aiExtra = t=>!!t.ai&&t.stan0!=="glowna";
TASKS.push(...AI_ALL.filter(t=>t.stan==="glowna"));
AI_ALL.forEach((t,i)=>{Object.assign(t,{ai:true,stan0:t.stan,options:t.options||null,i:TASKS.length+i,kind:TYPE_LABEL[t.type],formulas:t.formulas||["2023"],also:[],review:[],sheet:"Zadanie ułożone przez AI",number:t.id,page:"–",sheetKey:0,numKey:0});byId[t.id]=t});
const aiNote=t=>t.ai?'<p class="corn ain"><b>Zadanie ułożone przez AI</b> – nie pochodzi z arkusza CKE'+(aiExtra(t)?" i może zawierać błędy.":". Sprawdził je autor strony, ale nadal może zawierać błędy.")+" Jeśli coś się nie zgadza, zgłoś błąd."+'</p>':t.pryw?'<p class="corn ain"><b>Zadanie prywatne</b> – widać je tylko na tym urządzeniu. Rozwiązanie ułożyła AI, więc może zawierać błędy.</p>':"";
const SECTIONS = [...new Set(TASKS.map(t=>t.section))].sort((a,b)=>a.localeCompare(b,"pl"));
/* arkusze: klucz „poziom|nazwa” -> zadania z numerem i stroną w TYM arkuszu (zadanie scalone należy do dwóch arkuszy) */
const sheetKeyOf = name => {const m=String(name).match(/^(\S+) (\d{4})/);return m?(+m[2])*100+(MONTHS[m[1]]||0):0};
const SHEETS={};
function addSheet(t,sheet,number,page){const k=t.level+"|"+sheet;
  const sh=SHEETS[k]||(SHEETS[k]={k,level:t.level,sheet,key:sheetKeyOf(sheet),items:new Map()});
  const p=String(number).split(".");sh.items.set(t.id,{sheet,number:String(number),page,numKey:(+p[0])*100+(+p[1]||0)})}
TASKS.forEach(t=>{if(t.ai)return;addSheet(t,t.sheet,t.number,t.page);t.also.forEach(a=>addSheet(t,a.sheet,a.number,a.page))});
const SHEET_LIST=Object.values(SHEETS).sort((a,b)=>a.level.localeCompare(b.level)||b.key-a.key||a.sheet.localeCompare(b.sheet,"pl"));
const sheetLabel=sh=>sh.sheet+" · "+(sh.level==="podstawowy"?"podst.":"rozsz.")+" ("+sh.items.size+")";
/* części jednego zadania (18.1, 18.2…) w danym arkuszu: [[id, numer], …]; pusta lista, gdy zadanie nie ma części */
function sibsOf(t,sheet){const sh=!t.ai&&SHEETS[t.level+"|"+sheet],me=sh&&sh.items.get(t.id);if(!me||!me.number.includes("."))return[];
  const l=[...sh.items].filter(x=>x[1].number.includes(".")&&x[1].number.split(".")[0]===me.number.split(".")[0]).sort((a,b)=>a[1].numKey-b[1].numKey);return l.length>1?l.map(x=>[x[0],x[1].number]):[]}
function sibsHTML(t,sheet){const l=sibsOf(t,sheet);return l.length?'<div class="zcz" role="group" aria-label="Części zadania '+esc(l[0][1].split(".")[0])+'"><span>Części zadania '+esc(l[0][1].split(".")[0])+':</span>'+l.map(([id,n])=>'<button type="button" data-part="'+esc(id)+'" aria-pressed="'+(id===t.id)+'" aria-label="Zadanie '+esc(n)+'">'+esc(n)+"</button>").join("")+"</div>":""}
const topicsOf = sec => [...new Set(TASKS.filter(t=>!sec||t.section===sec).map(t=>t.topic))].sort((a,b)=>a.localeCompare(b,"pl"));

/* =====================================================================
   3. NARZĘDZIA: tekst, wzory, porównywanie odpowiedzi
   ===================================================================== */
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
/* tekst do wyszukiwania powstaje dopiero przy pierwszym szukaniu (szybszy start na telefonie) */
const searchOf=t=>t.search||(t.search=taskSearch(t));
function taskSearch(t){return plain([t.question,Object.values(t.options||{}).join(" "),t.section,t.topic,t.sheet,t.number,...(t.also||[]).map(a=>a.sheet+" "+a.number)].join(" "))}
/* „formuła 2015 · 2023” – zadanie scalone należy do obu formuł */
const formulaLabel=t=>"formuła "+[...t.formulas].sort().join(" · ");
function alsoHTML(t,shown){const src=[{sheet:t.sheet,number:t.number,page:t.page},...(t.also||[])].filter(a=>a.sheet!==shown);
  return t.also&&t.also.length&&src.length?'<div class="src als">także: '+src.map(a=>esc(a.sheet)+", zad. "+esc(a.number)+" · s. "+esc(a.page)).join("; ")+"</div>":""}
function plain(s){return String(s).replace(/\[\[FIG:[^\]]+\]\]/g," ").replace(/\\[a-zA-Z]+/g," ").replace(/[$^_{}]/g," ").replace(/\s+/g," ").toLowerCase().trim()}
function cleanLines(s){return String(s||"").split("\n").map(l=>l.trim()).filter(l=>l&&!JUNK_LINES.some(r=>r.test(l)))}
/* rysunek: [ścieżka, szerokość, wysokość] (img/…, ładowany przy przewinięciu) albo dawny data URI */
function imgHTML(im){if(!im)return"";const a=Array.isArray(im)?im:[im,0,0];
  return'<img class="fi" src="'+esc(a[0])+'" alt="rysunek do zadania" title="Powiększ rysunek" tabindex="0" role="button" aria-label="Rysunek do zadania – powiększ" loading="lazy" decoding="async"'+(a[1]?' width="'+a[1]+'" height="'+a[2]+'"':"")+">"}
/* podpunkty z kropką: w danych „$\bullet$ tekst” albo „$\bullet K_{1}$ tekst”, często kilka w jednej linii –
   każdy podpunkt dostaje własną linię zaczynającą się od „• ” (kropka jest wtedy poza wzorem) */
function splitBullets(l){if(!/\\bullet|•/.test(l))return[l];
  return l.split(/(\$[^$]*\$)/).map((x,i)=>i%2?x.replace(/^\$\s*\\bullet(?![a-zA-Z])\s*([^$]*)\$$/,(_,r)=>"\n• "+(r.trim()?"$"+r.trim()+"$":"")):x.replace(/•\s*/g,"\n• ")).join("")
    .split("\n").map(x=>x.trim()).filter(x=>x&&x!=="•")}
/* długi wzór w zdaniu: dzielony przed znakami relacji i strzałkami, a bardzo długi także przed „+”, „−”, „·” (poza nawiasami i układami), żeby na telefonie mógł przejść
   do następnej linii zamiast wystawać poza kartę; „$a=b=c$” → „$a$ $=b$ $=c$” */
const mathLen=s=>s.replace(/\\(?:sin|cos|tg|operatorname|log|iff|Rightarrow|Leftrightarrow)(?![a-z])/g,"###").replace(/\\[a-zA-Z]+/g,"#").replace(/[{}^_\s]/g,"").length;
function splitMath(s,rel,min,deep){const out=[];let d=0,cur="",m;
  const re=/\\(?:left|right)\s*(?:\\[a-zA-Z{}|]+|.)|\\(?:begin|end)(?=\{)|\\[a-zA-Z]+|\\.|[\s\S]/g;
  while((m=re.exec(s))){const x=m[0];
    if(/^\\left(?![a-z])/.test(x)||x==="\\begin"||(!deep&&x==="\\langle")||(deep?/^{$/:/^[{(\[]$/).test(x))d++;
    else if(/^\\right(?![a-z])/.test(x)||x==="\\end"||(!deep&&x==="\\rangle")||(deep?/^}$/:/^[})\]]$/).test(x))d--;
    else if(d===0&&rel.test(x)&&cur.trim()&&mathLen(cur)>=min&&!/(?:\\(?:not|displaystyle|cdot)|[=<>+\-])\s*$/.test(cur)){out.push(cur.trim());cur=""}
    cur+=x}
  return d===0?out.concat(cur.trim()):[s]}
function breakMath(l){return l.replace(/\$([^$]*)\$/g,(all,s)=>{if(mathLen(s)<20)return all;
  if(/^\([^()]*\)(?:,\s*\([^()]*\))+$/.test(s))return s.split(/(?<=\)),/).map(x=>"$"+x.trim()+"$").join(", ");   // lista par (1,2),(1,8),…
  const p=splitMath(s,/^(?:[=<>]|\\(?:approx|ne|le|ge|Rightarrow|Leftrightarrow|implies|iff))$/,1)
    .flatMap(x=>mathLen(x)>24?splitMath(x,/^(?:[+\-]|\\cdot)$/,12):[x]);
  return p.length<2?all:p.map(x=>"$"+x+"$").join(" ")})}
/* odpowiedzi do wyboru wpisane w jednej linii („A. … B. … C. …”) – każda w osobnej; same podpisy rysunków „A. B.” zostają */
function splitChoices(l){if(!/^[A-H]\. /.test(l))return[l];
  const out=[""];let c=l.charCodeAt(0);
  l.split(/(\$[^$]*\$)/).forEach((x,i)=>{if(i%2){out[out.length-1]+=x;return}
    x.split(/(?<=\s)(?=[A-H]\. )/).forEach((y,j)=>{if(j&&y.charCodeAt(0)===c+1){c++;out.push(y)}else out[out.length-1]+=y})});
  const p=out.map(x=>x.trim());return p.length>1&&p.every(x=>x.length>3)?p:[l]}
/* wynik z kilkoma częściami („1. …; 2. …”, „a) …; b) …”) – każda część w osobnej linii (dane bez zmian: z nich korzysta sprawdzanie) */
const answerLines=a=>String(a||"").split(/(\$[^$]*\$)/).map((x,i)=>i%2?x:x.replace(/;\s+/g,"\n")).join("");
const partLines=a=>a.map((x,k)=>'<div class="anp"><b>'+(k+1)+".</b> "+x+"</div>").join("");
function rich(s,blk){let k=0;return cleanLines(s).flatMap(splitBullets).flatMap(splitChoices).map(l=>{
  const li=l.startsWith("• ");if(li)l=l.slice(2).trim();
  const m=l.match(/^\[\[FIG:([^\]]+)\]\]$/);
  if(m) return imgHTML(IMAGES[m[1]]);
  const eq=!li&&/^\$[^$]*\$$/.test(l);
  /* wzór w osobnej linii z ułamkiem/granicą/symbolem Newtona/sumą/całką – w trybie wyświetlanym (większy, czytelniejszy) */
  if(eq&&TALL_MATH.test(l)&&!/\\displaystyle/.test(l))l="$\\displaystyle "+l.slice(1);
  if(!eq)l=breakMath(l);
  /* blk(k) – HTML k-tej luki („……”) poza wzorami $…$ (pola do wpisania w trybie nauki i arkuszu) */
  return '<div class="ln'+(eq?" eq":"")+(li?" li":"")+'">'+(blk&&!eq?l.split(/(\$[^$]*\$)/).map((x,i)=>i%2?esc(x):esc(x).replace(BLANK_RE,()=>blk(k++))).join(""):esc(l))+"</div>";}).join("")}
/* zadania z kilkoma wykropkowanymi miejscami: osobne pole w miejscu każdej luki
   - odpowiedź „1. …; 2. …”, „1) …; 2) …” albo litery „C, F”, liczba części = liczba luk w treści (inaczej zwykłe jedno pole),
   - same litery (albo „A albo B oraz 1., 2. albo 3.”, wynik „A, 2”) – wybierane z listy; druga odmiana ma listy pod treścią (below),
   - litery w jednym zdaniu („… oraz …”) – w dowolnej kolejności, pozostałe – po kolei. */
const BLANK_RE=/(?:…|\.{3,})[….]*/g;
const blankCache=new Map();
/* litery do wyboru w kolejnych lukach: „spośród A–D oraz … spośród E–H” (osobno) albo jeden zakres „A–F” */
function blankOpts(q,n){const all="ABCDEFGH",rg=(a,b)=>all.slice(all.indexOf(a),all.indexOf(b)+1).split("");
  const two=q.match(/spośród ([A-H])–([A-H]) oraz odpowiedź spośród ([A-H])–([A-H])/);if(two&&n===2)return[rg(two[1],two[2]),rg(two[3],two[4])];
  const m=q.match(/literami\s+A–([B-H])/);return Array(n).fill(rg("A",m?m[1]:"F"))}
function blankParts(t){if(!t||t.type!=="open")return null;if(blankCache.has(t.id))return blankCache.get(t.id);
  const a=String(t.answer||"").trim();let p=null,r=null;
  if(/^1[.)]\s/.test(a))p=a.split(/;\s*(?=\d+[.)]\s)/).map(x=>x.replace(/^\d+[.)]\s+/,"").trim());
  else if(/^[A-C]\s*,\s*[1-3]$/.test(a)){const q=t.question,L=/odpowiedź A, B albo C/.test(q)?3:2,D=/1\. albo 2\./.test(q)&&!/2\. albo 3\./.test(q)?2:3;
    r={parts:a.split(",").map(x=>x.trim()),letters:true,any:false,below:true,opts:[["A","B","C"].slice(0,L),["1","2","3"].slice(0,D)]}}
  else if(/^[A-H](\s*,\s*[A-H])+$/.test(a))p=a.split(",").map(x=>x.trim());
  if(p&&p.length>1&&p.every(Boolean)){
    const per=cleanLines(t.question).map(l=>/^\$[^$]*\$$/.test(l)||/^\[\[FIG:/.test(l)?0:l.split(/(\$[^$]*\$)/).filter((x,i)=>!(i%2)).reduce((n,x)=>n+(x.match(BLANK_RE)||[]).length,0)),
      n=per.reduce((x,y)=>x+y,0),letters=p.every(x=>/^[A-H]$/.test(x));
    if(n===p.length)r={parts:p,letters,any:letters&&per.some(x=>x===n),opts:letters?blankOpts(t.question,n):null}}
  blankCache.set(t.id,r);return r}
function blankHTML(bl,k,v){
  if(bl.letters){v=String(v||"").trim().toUpperCase();return'<select class="blk let" data-b="'+k+'" aria-label="Odpowiedź w miejscu '+(k+1)+'"><option value="">–</option>'+bl.opts[k].map(o=>'<option'+(o===v?" selected":"")+">"+o+"</option>").join("")+"</select>"}
  return'<input type="text" class="blk" data-b="'+k+'" aria-label="Odpowiedź w miejscu '+(k+1)+'" value="'+esc(v||"")+'" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next">'}
const blankVals=()=>[...document.querySelectorAll("#studyBody .blk")].map(i=>i.value);
/* które luki wypełniono dobrze (tablica true/false) */
function blankScore(t,vals){const b=blankParts(t);
  if(b.letters&&!b.any)return b.parts.map((c,k)=>String(vals[k]||"").trim().toUpperCase()===c);
  if(b.any){const want=new Set(b.parts),seen=new Set();return b.parts.map((_,k)=>{const v=String(vals[k]||"").toUpperCase().replace(/[^A-H]/g,"");const g=v.length===1&&want.has(v)&&!seen.has(v);seen.add(v);return g})}
  return b.parts.map((c,k)=>checkAnswer(String(vals[k]||""),c))}
/* odpowiedź (jedno pole albo luki) bez błędu, ale z przybliżeniem zamiast dokładnego wyniku */
function isNear(t,a){if(t.type!=="open"||!a)return false;const b=blankParts(t);if(!b||!Array.isArray(a))return!Array.isArray(a)&&answerVerdict(a,t.answer)==="near";
  if(b.letters)return false;const v=b.parts.map((c,k)=>answerVerdict(String(a[k]||""),c));return v.every(Boolean)&&v.includes("near")}
const blankHint=(bl,av)=>bl.below?'<div class="blrow"><span>Twoja odpowiedź:</span>'+bl.parts.map((_,k)=>blankHTML(bl,k,av&&av[k])).join("<span>oraz</span>")+"</div>"
  :'<p class="xmeta">'+(bl.letters?"Wybierz odpowiedzi z list w treści zadania":"Wpisz odpowiedzi w wykropkowanych miejscach w treści")+(bl.any?", w dowolnej kolejności":"")+".</p>";
/* kilka części odpowiedzi: „A oraz 2” w jednej linii albo każda część w osobnej */
const partsHTML=(bl,a)=>bl&&bl.below?a.join(" oraz "):partLines(a);
const partHTML=(bl,x)=>bl.letters?"<b>"+esc(x)+"</b>":esc(x.indexOf("$")>=0?x:"$"+x+"$");
let lastBlk=null;
/* pole, do którego wpisują przyciski matematyczne: ostatnio używane (wynik, luka, rozwiązanie, dowód),
   a gdy żadnego nie użyto – pierwsze aktywne; zablokowane pola (po „Sprawdź”) są pomijane */
const MATH_FIELDS="#studyBody .blk,#sIn,#sWork,#xIn,#xWork";
function curField(){const ok=f=>f&&f.isConnected&&!f.disabled;if(ok(lastBlk))return lastBlk;
  return[...document.querySelectorAll(MATH_FIELDS)].find(ok)||null}
const TALL_MATH=/\\(d?frac|lim|binom|sum|int|prod)\b/;
/* MathJax (najcięższa praca dla procesora):
   - przebiegi w kolejce, nigdy kilka naraz,
   - przed podmianą treści zwalniamy zapamiętane wzory (typesetClear) – inaczej pamięć rośnie z każdym filtrem i zadaniem,
   - karty na liście są przeliczane dopiero, gdy zbliżają się do ekranu (lazyTypeset). */
let mjQueue=Promise.resolve();
/* MathJax przed każdym przebiegiem wstawia próbki tekstu i mierzy czcionkę, czyli wymusza dodatkowe przeliczenie układu.
   Wynik zależy tylko od czcionki, więc mierzymy raz dla każdej (110 = STATE.METRICS). Pomiar ukrytego elementu nie jest zapamiętywany. */
let mjMetrics=null;
function cacheMetrics(){if(mjMetrics)return;mjMetrics=new Map();
  try{const o=MathJax.startup.document.outputJax,full=o.getMetrics.bind(o);
    o.getMetrics=html=>{const l=[];for(const m of html.math){const e=m.start.node&&m.start.node.parentNode;if(m.state()>=110||!e)continue;
        const s=getComputedStyle(e);l.push([m,e,s.fontSize+"|"+s.fontFamily+"|"+m.display])}
      if(l.some(x=>!mjMetrics.has(x[2]))){full(html);l.forEach(([m,e,k])=>{if(!mjMetrics.has(k)&&e.getClientRects().length)mjMetrics.set(k,{...m.metrics})});return}
      o.setDocument(html);l.forEach(([m,e,k])=>{const x=mjMetrics.get(k);m.setMetrics(x.em,x.ex,x.containerWidth,x.lineWidth,x.scale);m.state(110)})}}catch(e){}}
function typeset(el,n){n=n||0;const els=Array.isArray(el)?el:[el];if(!els.length)return;
  if(window.MathJax&&MathJax.typesetPromise){cacheMetrics();mjQueue=mjQueue.then(()=>MathJax.typesetPromise(els.filter(e=>e.isConnected))).then(()=>fitMath(els)).catch(()=>{})}
  else if(n<40){setTimeout(()=>typeset(els,n+1),500)}}
/* wzór w osobnej linii szerszy niż karta (telefon):
   - trochę za szeroki – mniejsza czcionka,
   - dużo za szeroki – dzielony przed znakami relacji, ∪, „+”, „−”, „·” na kawałki, które same przechodzą do następnej linii,
   - kawałek, którego nie da się podzielić (długi pierwiastek, ułamek) – mniejsza czcionka; dopiero poniżej FIT_MIN zostaje przewijanie. */
const FIT_ONE=.8,FIT_MIN=.5;
const eqRatio=e=>e.clientWidth?(e.clientWidth-1)/e.scrollWidth:1;
/* Mierzenie wzoru zmusza telefon do przeliczenia układu, więc mierzymy tylko te, które mogą się nie zmieścić.
   Szerokość z atrybutu SVG (w ex) razy 11 px (we wzorze w osobnej linii 14 px) to szacunek z zapasem; w tabelach i odpowiedziach miejsca jest mniej. */
const mayOverflow=(m,k)=>parseFloat((m.querySelector("svg")||m).getAttribute("width"))*k*SET.font/100<=(m.closest("td,.opts")?innerWidth*.2:innerWidth-150)?false:true;
const eqMay=e=>{const l=e.querySelectorAll('mjx-container[jax="SVG"]');return l.length!==1||e.childNodes.length!==1||!!e.dataset.fit||mayOverflow(l[0],14)};
function wideEqs(els){return els.filter(e=>e.isConnected).flatMap(e=>[...(e.matches(".eq")?[e]:[]),...e.querySelectorAll(".eq")]).filter(eqMay).map(e=>[e,eqRatio(e)]).filter(x=>x[0].scrollWidth>x[0].clientWidth+1&&x[0].clientWidth)}
function shrinkEqs(l){l.forEach(([e,r])=>{const k=Math.max(FIT_MIN,r*(+e.dataset.fit||1));e.dataset.fit=k.toFixed(3);e.style.fontSize=(125*k).toFixed(1)+"%"})}
const EQ_CUTS=[/^\\(?:land|lor|wedge|vee|Rightarrow|Leftrightarrow|implies|iff|quad)$/,/^(?:[=<>]|\\(?:approx|ne|neq|le|ge|leq|geq|cup))$/,/^[+\-]$/,/^\\cdot$/,/^[+\-]$/];
/* kawałki wzoru przy podziale stopnia n: 1 – „∧”, „∨”, strzałki, 2 – także relacje, 3 – także „+” i „−”, 4 – także „·”, 5 – także „+” i „−” w zwykłych nawiasach */
function eqPieces(s,n){const big=/^\s*\\displaystyle/.test(s);let p=[s.replace(/^\s*\\displaystyle\s*/,"")];
  for(let i=0;i<n;i++)p=p.flatMap(x=>i>1&&mathLen(x)<=14?[x]:splitMath(x,EQ_CUTS[i],i>1?5:1,i===4));
  if(p.length>1&&/^(?:=|\\cdot|[+\-])$/.test(p[p.length-1])){const z=p.pop();p[p.length-1]+=z}   // samotny znak na końcu zostaje przy poprzednim kawałku
  return p.map(x=>"$"+(big?"\\displaystyle ":"")+(/^(?:[+\-]|\\cdot|\\cup)/.test(x)?"{}":"")+x.replace(/^\\(land|lor|wedge|vee)(?![a-z])/,"\\$1\\;")+"$")}
const eqSrc=new WeakMap();
/* wzór w zdaniu lub w odpowiedzi szerszy niż cała linia (najmniejsze telefony) – mniejsza czcionka */
function fitInline(els){if(innerWidth>640)return;
  els.filter(e=>e.isConnected).flatMap(e=>[...e.querySelectorAll('mjx-container[jax="SVG"]')]).filter(c=>!c.closest(".eq")&&mayOverflow(c,11)&&c.parentElement.clientWidth)
    .map(c=>{const p=c.parentElement,b=p.getBoundingClientRect(),q=getComputedStyle(p),g=c.firstElementChild.getBoundingClientRect();return[c,g.width,g.right-(b.right-parseFloat(q.paddingRight)-parseFloat(q.borderRightWidth))]})
    .filter(x=>x[2]>1).forEach(([c,w,o])=>{c.style.fontSize=(118*Math.max(FIT_MIN,(w-o-1)/w)).toFixed(1)+"%";c.dataset.fit=1})}
async function fitMath(els){
  fitInline(els);
  const w=wideEqs(els);if(!w.length)return;const doc=MathJax.startup.document;let cut=[];
  w.forEach(([e,r])=>{if(e.dataset.brk||r>=FIT_ONE||!doc.getMathItemsWithin)return;const it=doc.getMathItemsWithin(e);if(it.length===1){eqSrc.set(e,it[0].math);cut.push(e)}});
  const only=new Set(cut);shrinkEqs(w.filter(x=>!only.has(x[0])));
  for(let n=1;n<=5&&cut.length;n++){
    const brk=cut.filter(e=>{const p=eqPieces(eqSrc.get(e),n);if(p.length<2||p.length===+e.dataset.brk)return false;
      clearMath(e);e.textContent=p.join(" ");e.dataset.brk=p.length;return true});
    if(brk.length)await MathJax.typesetPromise(brk);
    cut=wideEqs(cut).filter(x=>x[1]<(n<4?FIT_ONE:.7)).map(x=>x[0])}   // trochę za szeroki kawałek – wystarczy mniejsza czcionka
  for(let i=0;i<3;i++)shrinkEqs(wideEqs(w.map(x=>x[0])).filter(x=>!(+x[0].dataset.fit<=FIT_MIN)))}
/* rozwinięte „Wynik”/„Rozwiązanie” i obrót telefonu: szerokość znana dopiero teraz */
document.addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open&&window.MathJax&&MathJax.typesetPromise)mjQueue=mjQueue.then(()=>fitMath([d])).catch(()=>{})},true);
{let w=innerWidth,t=null;addEventListener("resize",()=>{if(innerWidth===w)return;clearTimeout(t);t=setTimeout(()=>{w=innerWidth;refitMath()},200)})}
function refitMath(){if(!window.MathJax||!MathJax.typesetPromise)return;
  document.querySelectorAll(".eq[data-fit],mjx-container[data-fit]").forEach(e=>{e.style.fontSize="";delete e.dataset.fit});mjQueue=mjQueue.then(()=>fitMath([document.body])).catch(()=>{})}
function clearMath(el){try{if(window.MathJax&&MathJax.typesetClear)MathJax.typesetClear([el])}catch(e){}}
function setHTML(el,h){clearMath(el);el.innerHTML=h}
let mjIO=null,mjBatch=[],mjTimer=null;
function lazyTypeset(cards){
  if(!("IntersectionObserver" in window)){typeset(cards);return}
  if(!mjIO)mjIO=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){mjIO.unobserve(e.target);mjBatch.push(e.target)}});
    clearTimeout(mjTimer);mjTimer=setTimeout(()=>{const b=mjBatch;mjBatch=[];typeset(b)},60)},{rootMargin:"800px 0px"});
  cards.forEach(c=>mjIO.observe(c))}
function plural(n){return n===1?"zadanie":(n%10>=2&&n%10<=4&&(n%100<10||n%100>=20))?"zadania":"zadań"}
function optionsHTML(t){return t.options?'<div class="opts">'+["A","B","C","D"].map(k=>'<div class="opt"><b>'+k+'.</b><span>'+esc(breakMath(String(t.options[k])))+"</span></div>").join("")+"</div>":""}
/* zadania prawda/fałsz: treść kończy się stwierdzeniami „1. …”, „2. …” (tyle, ile odpowiedzi w answer) */
const PF_NAME={P:"Prawda",F:"Fałsz"};
function pfParts(t){if(t.type!=="pf")return null;const n=String(t.answer||"").split(",").length,ls=cleanLines(t.question);
  if(ls.length<n)return null;const st=ls.slice(-n);
  if(st.some((l,k)=>!l.startsWith((k+1)+". ")))return null;
  return{intro:ls.slice(0,-n).join("\n"),st:st.map(l=>l.replace(/^\d+\.\s+/,""))}}
/* tabela stwierdzeń jak w arkuszu CKE; attr: data-pfc (karta – sprawdzanie od razu) albo data-pf (tryb nauki) */
function pfTable(st,attr){return'<table class="pft"><thead><tr><th>Stwierdzenie</th><th>P</th><th>F</th></tr></thead><tbody>'
  +st.map((x,k)=>'<tr '+attr+'="'+k+'"><td><b>'+(k+1)+'.</b> '+esc(x)+'</td><td><button type="button" data-v="P" aria-pressed="false" aria-label="Stwierdzenie '+(k+1)+': prawda">P</button></td><td><button type="button" data-v="F" aria-pressed="false" aria-label="Stwierdzenie '+(k+1)+': fałsz">F</button></td></tr>').join("")
  +'</tbody></table>'+(attr==="data-pfc"?'<div class="pfres" aria-live="polite"></div>':"")}
function questionHTML(t,attr){const pf=pfParts(t);if(pf)return rich(pf.intro)+pfTable(pf.st,attr||"data-pfc");return rich(t.question)+optionsHTML(t)}
/* klik P/F na karcie: po zaznaczeniu wszystkich stwierdzeń od razu pokazuje, które są dobrze */
function pfCardClick(b){const tr=b.closest("[data-pfc]"),tb=tr.closest("table"),card=tb.closest("[data-id]"),t=card&&byId[card.dataset.id];if(!t)return;
  tr.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
  const rows=[...tb.querySelectorAll("[data-pfc]")],got=rows.map(r=>{const x=r.querySelector('[aria-pressed="true"]');return x?x.dataset.v:""}),res=tb.nextElementSibling;
  rows.forEach(r=>r.classList.remove("good","bad"));if(got.some(x=>!x)){if(res)res.textContent="";return}
  const want=t.answer.split(",").map(x=>x.trim());let ok=0;rows.forEach((r,k)=>{const g=got[k]===want[k];ok+=g;r.classList.add(g?"good":"bad")});
  if(res){res.className="pfres "+(ok===rows.length?"good":"bad");res.textContent=ok===rows.length?"Dobrze! Wszystkie stwierdzenia ocenione poprawnie.":"Poprawnie: "+ok+" z "+rows.length+". Możesz zmienić zaznaczenie albo zajrzeć do wyniku."}}
function pfAnswerHTML(t){return partLines(t.answer.split(",").map(x=>PF_NAME[x.trim()]||esc(x.trim())))}
function answerHTML(t){
  if(t.type==="pf"&&/^[PF](\s*,\s*[PF])*$/.test(String(t.answer||"").trim()))return pfAnswerHTML(t);
  if(t.type==="abcd"){const k=t.answer.trim();return "<b>"+esc(k)+".</b> "+(t.options&&t.options[k]?esc(t.options[k]):"")}
  return rich(answerLines(t.answer))||'<span class="muted">Brak odpowiedzi w bazie.</span>'}
/* ROZWIĄZANIA są w osobnym pliku (rozwiazania-<skrót>.js, adres w window.ROZW_SRC), wczytywanym przy pierwszym otwarciu
   rozwiązania albo na początku nauki / arkusza. Do tego czasu w ich miejscu stoi [data-sol], podmieniane w fillSolutions.
   Skrypt zamiast fetch: działa też, gdy index.html jest otwarty z dysku (file://). */
let solState="",solWait=null;                  // "" | "ok" | "err"
function loadSolutions(){
  if(solState==="ok")return Promise.resolve(true);if(solWait)return solWait;
  solState="";document.querySelectorAll("[data-sol]").forEach(el=>{el.innerHTML=solWaitHTML()});
  return solWait=new Promise(done=>{const s=document.createElement("script");
    const end=ok=>{solWait=null;s.remove();solState=ok?"ok":"err";fillSolutions();done(ok)};
    s.onload=()=>{const d=window.ROZW;if(!d){end(false);return}
      [...TASKS,...AI_TASKS].forEach(t=>{if(!t.pryw)t.solution=d[t.id]||""});delete window.ROZW;end(true)};
    s.onerror=()=>end(false);s.src=window.ROZW_SRC;document.head.appendChild(s)})}
const solWaitHTML=()=>solState==="err"?'Nie udało się wczytać rozwiązań. Sprawdź internet albo odśwież stronę. <button type="button" data-solre>Spróbuj ponownie</button>':"Wczytuję rozwiązanie…";
function fillSolutions(){const ty=[];document.querySelectorAll("[data-sol]").forEach(el=>{
    if(solState!=="ok"){el.innerHTML=solWaitHTML();return}
    const p=el.parentNode,d=p.closest("details");el.outerHTML=solutionHTML(byId[el.dataset.sol]);
    if(!d||d.open||!p.closest("#list,.xr"))ty.push(p);else delete d.dataset.t});   // zamknięte na liście i w wyniku arkusza składa dopiero otwarcie
  if(ty.length)typeset(ty)}
document.addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open&&solState!=="err"&&d.querySelector("[data-sol]"))loadSolutions()},true);
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-solre]"))loadSolutions()});
/* rozwiązanie z kilkoma sposobami (linie „Sposób I”, „Sposób II (…)”, „Sposób 1.”) – każdy sposób na osobnej zakładce:
   - przełączanie: zakładki, przycisk „Następny” na dole, przesunięcie palcem w bok, strzałki na klawiaturze,
   - tekst przed pierwszym nagłówkiem (oznaczenia, rysunek) jest nad zakładkami; gdy pierwszy nagłówek to „Sposób II”, ten tekst jest sposobem I,
   - wzory w ukrytych zakładkach składane są dopiero po otwarciu (klasa tex2jax_ignore – MathJax je pomija). */
const WAY_RE=/^(Sposób (?:[IVX]+[a-z]?|\d+))\.?(?:\s*\((.*)\))?[.:]?$/;
function splitWays(s){const pre=[],ways=[];String(s).split("\n").forEach(l=>{const m=l.trim().match(WAY_RE);
    if(m)ways.push({name:m[1],note:m[2]||"",body:[]});else(ways.length?ways[ways.length-1].body:pre).push(l)});
  if(ways.length&&ways[0].name==="Sposób II"&&pre.some(l=>l.trim()))ways.unshift({name:"Sposób I",note:"",body:pre.splice(0)});
  return ways.length>1?{pre:pre.join("\n"),ways}:null}
function waysHTML(s){const w=splitWays(s);if(!w)return rich(s);const n=w.ways.length;
  return rich(w.pre)+'<div class="sps"><div class="spq">'+(TOUCH?"":"To zadanie ma ")+n+" "+pl3(n,"sposoby","sposobów")+' rozwiązania'+(TOUCH?" · przesuń palcem w bok":":")+'</div><div class="spn'+(n>3?" spm":"")+'" role="tablist" aria-label="Sposoby rozwiązania">'
    +w.ways.map((x,i)=>'<button type="button" role="tab" data-way="'+i+'" aria-selected="'+(!i)+'" tabindex="'+(i?-1:0)+'" aria-label="'+esc(x.name)+'">'+esc(x.name).replace(/^Sposób /,"<span>Sposób </span>")+"</button>").join("")+"</div>"
    +w.ways.map((x,i)=>'<div class="spp'+(i?" tex2jax_ignore":"")+'" role="tabpanel" aria-label="'+esc(x.name)+'"'+(i?" hidden":"")+'><div class="sph"><b>'+esc(x.name)+"</b>"+(x.note?" – "+esc(x.note):"")+"</div>"+rich(x.body.join("\n"))
      +'<div class="spb">'+(i?'<button type="button" data-way="'+(i-1)+'">← '+esc(w.ways[i-1].name)+"</button>":"")+(i<n-1?'<button type="button" class="spx" data-way="'+(i+1)+'">'+esc(w.ways[i+1].name)+" →</button>":"")+"</div></div>").join("")+"</div>"}
function showWay(box,i,focus){const tabs=[...box.querySelectorAll('[role="tab"]')],ps=[...box.querySelectorAll(".spp")],old=ps.findIndex(p=>!p.hidden);if(i===old||!ps[i])return;
  tabs.forEach((b,k)=>{b.setAttribute("aria-selected",k===i);b.tabIndex=k===i?0:-1});
  ps.forEach((p,k)=>{p.hidden=k!==i});const p=ps[i],go=()=>{clearTimeout(tm);p.classList.remove("spw");p.classList.add(i>old?"spr":"spl")};let tm=0;ps.forEach(x=>{x.classList.remove("spl","spr","spw");x.style.transform=""});
  if(p.classList.contains("tex2jax_ignore")){p.classList.remove("tex2jax_ignore");typeset(p);     // wolniejszy telefon: nie pokazuj surowego $…$, zanim wzory będą złożone
    if(window.MathJax&&MathJax.typesetPromise){p.classList.add("spw");tm=setTimeout(go,1500);mjQueue.then(()=>{if(p.classList.contains("spw"))go()})}else go()}
  else{void p.offsetWidth;go();if(window.MathJax&&MathJax.typesetPromise)mjQueue=mjQueue.then(()=>fitMath([p])).catch(()=>{})}   // po obrocie telefonu szerokość mogła się zmienić
  if(focus||tabs.includes(document.activeElement))tabs[i].focus({preventScroll:true});
  if(box.getBoundingClientRect().top<70)box.scrollIntoView({block:"start"})}   // długi sposób: pokaż początek następnego
function bindWays(){
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-way]");if(b)showWay(b.closest(".sps"),+b.dataset.way,true)});
  document.addEventListener("keydown",e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d||!e.target.matches||!e.target.matches('.spn [role="tab"]'))return;
    e.preventDefault();showWay(e.target.closest(".sps"),+e.target.dataset.way+d,true)});
  let st=null;
  document.addEventListener("touchstart",e=>{st=null;const t=e.touches[0],p=e.target.closest&&e.target.closest(".spp");
    if(!p||e.touches.length>1||t.clientX<24||t.clientX>innerWidth-24)return;      // przy krawędzi – gest „Wstecz” telefonu
    for(let n=e.target;n&&n!==p;n=n.parentElement)if(n.scrollWidth>n.clientWidth+1&&/auto|scroll/.test(getComputedStyle(n).overflowX))return;   // przewijany wzór
    st={p,x:t.clientX,y:t.clientY}},{passive:true});
  /* sposób przesuwa się za palcem (na pierwszym i ostatnim stawia opór) */
  const back=p=>{if(!p.style.transform)return;p.style.transition="transform .15s";p.style.transform="";setTimeout(()=>{p.style.transition=""},160)};
  document.addEventListener("touchmove",e=>{if(!st)return;const t=e.touches[0],dx=t.clientX-st.x,dy=t.clientY-st.y;
    if(e.touches.length>1||!st.on&&Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){back(st.p);st=null;return}
    if(!st.on&&Math.abs(dx)<12)return;st.on=true;const n=dx<0?st.p.nextElementSibling:st.p.previousElementSibling;
    st.p.style.transform="translateX("+dx*(n&&n.classList.contains("spp")?.6:.15)+"px)"},{passive:true});
  document.addEventListener("touchend",e=>{if(!st)return;const s=st,t=e.changedTouches[0],dx=t.clientX-s.x,dy=t.clientY-s.y;st=null;back(s.p);
    if(e.touches.length||!s.on||Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)||String(getSelection()))return;
    const box=s.p.closest(".sps");showWay(box,[...box.querySelectorAll(".spp")].indexOf(s.p)+(dx<0?1:-1))},{passive:true});
  document.addEventListener("touchcancel",()=>{if(st)back(st.p);st=null},{passive:true})}
function solutionHTML(t){if(t.solution===undefined)return'<div class="muted" data-sol="'+esc(t.id)+'">'+solWaitHTML()+"</div>";
  return t.solution?waysHTML(t.solution):'<span class="muted">Brak rozwiązania krok po kroku w bazie'+(t.type==="proof"?".":" – podana jest tylko odpowiedź.")+"</span>"}
/* normalizacja zapisu wyniku (LaTeX z bazy i tekst wpisany przez użytkownika) */
function normAns(s,dot){
  s=String(s).toLowerCase().replace(/\{,\}/g,".");if(dot)s=s.replace(/(\d),(?=\d)/g,"$1.");   // dot: każdy przecinek między cyframi jest dziesiętny, także obok nawiasów
  s=s.replace(/(^|[^\d.,^_}])(\d+)\s*\\[dt]?frac\{(\d+)\}\{(\d+)\}/g,"$1($2+$3/$4)").replace(/(^|[^\d.,^_/])(\d+)\s+(\d+)\/(\d+)(?!\d)/g,(m,p,a,b,c)=>+b<+c?p+"("+a+"+"+b+"/"+c+")":m);   // liczba mieszana
  s=s.replace(/\$/g,"").replace(/\\left|\\right|\\,|\\!|\\;|\\ |\\quad|\\text|\\mathrm/g,"").replace(/\\langle|⟨|〈/g,"[").replace(/\\rangle|⟩|〉/g,"]").replace(/\\dfrac|\\tfrac/g,"\\frac");
  for(let i=0;i<6;i++){s=s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g,"(($1)/($2))").replace(/\\sqrt\[(\d+)\]\{([^{}]*)\}/g,"root$1($2)").replace(/\\sqrt\{([^{}]*)\}/g,"sqrt($1)")}
  s=s.replace(/\\operatorname\{(\w+)\}/g,"$1").replace(/\\(sin|cos|log|ln|tg|ctg)\b/g,"$1").replace(/\\cdot|\\times|·|⋅|×|∙/g,"*").replace(/\\pi|π/g,"pi").replace(/√/g,"sqrt").replace(/\\le(q)?\b|≤/g,"<=").replace(/\\ge(q)?\b|≥/g,">=")
   .replace(/\\infty|∞/g,"inf").replace(/\\in\b|∈/g,"in").replace(/\\cup|∪/g,"u").replace(/\\pm|±/g,"+-").replace(/\\circ|°|\^\{\\circ\}/g,"").replace(/\\%|%/g,"")
   .replace(/[−–—]/g,"-").replace(/²/g,"^2").replace(/³/g,"^3").replace(/\^\{([^{}]*)\}/g,"^($1)").replace(/_\{([^{}]*)\}/g,"_$1").replace(/\s+/g,"").replace(/[{}]/g,"").replace(/\.$/,"");
  s=s.replace(/\^\((\w)\)/g,"^$1");
  for(let i=0;i<4;i++){s=s.replace(/\(\(((?:[^()]|\([^()]*\))*)\)\/\(((?:[^()]|\([^()]*\))*)\)\)/g,"$1/$2").replace(/(^|[^a-z\d])\((-?\d+(?:\.\d+)?|[a-z])\)/g,"$1$2")}
  s=s.replace(/sqrt(\d+(?:\.\d+)?|[a-z])/g,"sqrt($1)").replace(/root(\d+)(\d+|[a-z])/g,"root$1($2)");
  if(!/[()\[\]]/.test(s)) s=s.replace(/(\d),(\d)/g,"$1.$2");
  s=s.replace(/(\d|\))(zł|cm\^?2?|dm\^?2?|mm|m\^?2?|kg|mg|g|jednostek|stopni)+$/,"$1");
  s=s.replace(/[a-ząęółśżźćń]{3,}/g,w=>MATH_WORDS.has(w)?w:"");
  s=s.replace(/^[a-z](_\w+|\d+)?(\([a-z]\))?(=|in)(?=.)/,"").replace(/^(\|[a-z]{1,3}\||[a-z]{2,3})(_\w+)?=(?=.)/,"");
  return s}
function numVal(s){
  if(!/^[0-9a-z+\-*\/().^]+$/.test(s)) return null;
  let e=s.replace(/(\d|\))(?=sqrt|root|pi|\()/g,"$1*").replace(/root(\d+)\*?\(/g,"Rt($1)(").replace(/sqrt/g,"Math.sqrt").replace(/pi/g,"Math.PI").replace(/\^/g,"**");
  if(/[a-z]/.test(e.replace(/Math\.(sqrt|PI)|Rt/g,""))) return null;
  try{const v=Function("Rt",'"use strict";return ('+e+")")(n=>x=>x<0&&n%2?-Math.pow(-x,1/n):Math.pow(x,1/n));return typeof v==="number"&&isFinite(v)?v:null}catch(x){return null}}
const MATH_WORDS=new Set(["sqrt","root","sin","cos","tg","ctg","tan","log","ln","inf","pi"]);
/* wyrażenie z literami (np. 3/4x-3/4, -2(x-1)^2+8) -> funkcja JS; null, gdy nie da się bezpiecznie zinterpretować */
function compileExpr(s){
  if(!s||!/^[0-9a-z+\-*\/().^]+$/.test(s))return null;
  const toks=s.match(/\d+(?:\.\d+)?|sqrt|root\d|sin|cos|tg|ctg|tan|ln|log|pi|[a-z]|[+\-*\/().^]/g);
  if(!toks||toks.join("")!==s)return null;
  const FN={sqrt:"Math.sqrt",sin:"Math.sin",cos:"Math.cos",tg:"Math.tan",tan:"Math.tan",ctg:"1/Math.tan",ln:"Math.log",log:"Math.log10"};
  const vars=new Set();let js="",prev="";
  const isVal=t=>/^[\d.]|^[a-z]$|^pi$/.test(t)||t===")",isStart=t=>/^[\d.]|^[a-z]/.test(t)||t==="(";
  for(const t of toks){
    if(prev&&isVal(prev)&&isStart(t))js+="*";
    if(t==="-"&&(!prev||"(+-*/^".includes(prev)))js+="(-1)*";
    else if(t==="^")js+="**";
    else if(FN[t])js+=FN[t];
    else if(/^root\d$/.test(t))js+="R"+t[4];
    else if(t==="pi")js+="Math.PI";
    else if(/^[a-z]$/.test(t)){vars.add(t);js+="v_"+t}
    else js+=t;
    prev=t}
  const vs=[...vars].sort();
  try{const f=new Function(...vs.map(v=>"v_"+v),"R2","R3","R4","R5",'"use strict";return ('+js+")");
    const R=n=>x=>x<0&&n%2?-Math.pow(-x,1/n):Math.pow(x,1/n);
    return{vars:vs,f:(...a)=>f(...a,R(2),R(3),R(4),R(5))}}catch(e){return null}}
/* te same wartości w 5 losowych punktach (np. y=0,75x-0,75 i y=3/4x-3/4) */
function sameExpr(a,b){
  if(a.split("=").length>2||b.split("=").length>2)return false;
  const eqA=a.includes("="),eqB=b.includes("=");if(eqA!==eqB)return false;
  const side=s=>{if(!s.includes("="))return s;const[l,r]=s.split("=");return"("+l+")-("+r+")"};
  const A=compileExpr(side(a)),B=compileExpr(side(b));if(!A||!B||(!A.vars.length&&!B.vars.length))return false;
  const vs=[...new Set([...A.vars,...B.vars])],pick=(c,vals)=>c.vars.map(v=>vals[vs.indexOf(v)]);let ratio=null,n=0;
  for(let k=0;k<5;k++){const vals=vs.map((_,j)=>0.37+0.53*k+0.29*j);
    const x=A.f(...pick(A,vals)),y=B.f(...pick(B,vals));
    if(!isFinite(x)||!isFinite(y))continue;n++;
    if(!eqA){if(Math.abs(x-y)>1e-7*Math.max(1,Math.abs(x),Math.abs(y)))return false;continue}
    /* równania: lewa-prawa strona proporcjonalne (np. pomnożone stronami przez 5) */
    if(Math.abs(y)<1e-12){if(Math.abs(x)>1e-9)return false;continue}
    const r=x/y;if(ratio===null)ratio=r;else if(Math.abs(r-ratio)>1e-7*Math.max(1,Math.abs(ratio)))return false}
  return n>=3&&(eqA?ratio!==null&&Math.abs(ratio)>1e-12:true)}
/* przedziały i ich sumy w dowolnej kolejności: (-inf,-5)u(-1,3) */
function parseIntervals(s){const parts=s.split("u"),out=[];
  for(const p of parts){const m=p.match(/^([(\[])(.+)([)\]])$/);if(!m)return null;
    const ends=m[2].includes(";")?m[2].split(";").map(x=>x.replace(/,/g,".")):m[2].split(",");if(ends.length!==2)return null;
    const v=ends.map(e=>e==="inf"||e==="+inf"?Infinity:e==="-inf"?-Infinity:numVal(e));if(v.some(x=>x===null))return null;
    out.push([m[1],v[0],v[1],m[3],ends[0],ends[1]])}
  return out.sort((a,b)=>a[1]-b[1]||a[2]-b[2])}
/* (2,25,0): który przecinek rozdziela? – wszystkie odczyty z jednym średnikiem */
function pairReadings(s){const m=s.match(/^([(\[])([^()\[\];]*,[^()\[\];]*,[^()\[\];]*)([)\]])$/);if(!m)return[s];
  const p=m[2].split(",");return p.slice(1).map((_,i)=>m[1]+p.slice(0,i+1).join(",")+";"+p.slice(i+1).join(",")+m[3])}
function sameIntervals(a,b,near){const B=parseIntervals(b);return!!B&&pairReadings(a).some(r=>sameIntv(parseIntervals(r),B,near))}
function sameIntv(A,B,near){if(!A||A.length!==B.length)return false;
  const eq=(x,y,s,c)=>x===y||Math.abs(x-y)<=1e-9*Math.max(1,Math.abs(x))||!!near&&nearNum(s,c);
  return A.every((x,i)=>{const y=B[i];return eq(x[1],y[1],x[4],y[4])&&eq(x[2],y[2],x[5],y[5])&&(x[0]===y[0]||!isFinite(x[1]))&&(x[3]===y[3]||!isFinite(x[2]))})}
/* rozbicie wyniku na części: „x=1 lub x=2”, „x=4, y=8”, „1. 1; 2. 0”, „{0, π/6, π}” */
function answerItems(raw){
  let s=String(raw).replace(/\$/g," ").replace(/\\left|\\right/g,"").replace(/\\lor|\\vee|∨/g,";").replace(/\s+(lub|oraz|albo|i)\s+/gi,";").replace(/\\[{}]/g,m=>m[1]).trim();
  s=s.replace(/^[a-z]\s*(\\in|∈)\s*/i,"");
  const set=s.match(/^\{(.*)\}$/);
  const out=[];let depth=0,cur="";const src=set?set[1]:s;
  for(let i=0;i<src.length;i++){const c=src[i];
    if("([{".includes(c))depth++;else if(")]}".includes(c))depth--;
    if(depth<=0&&(c===";"||(c===","&&(set||/\s/.test(src[i+1]||"")||/^\s*[a-z](_\{?\w+\}?)?\s*=/i.test(src.slice(i+1)))))){out.push(cur);cur="";continue}
    cur+=c}
  out.push(cur);
  return out.map(x=>x.trim()).filter(Boolean).map(x=>{
    const en=x.match(/^(\d+\.|[a-d]\))\s+/);if(en)x=x.slice(en[0].length);
    const lb=x.match(/^\\?(\|?[a-z]{1,3}\|?(?:_\{?\w+\}?|\d+)?(?:\([a-z]\))?)\s*=(?!=)/i);
    return{pos:!!en,lab:lb?lb[1].replace(/[{}|_]/g,"").toLowerCase():null,val:x}})}
function sameOne(u,c){if(sameAnswer(u,c))return true;const b=normAns(c);return[normAns(u),normAns(u,true)].some(a=>!!a&&(sameIntervals(a,b)||sameExpr(a,b)))}
/* przybliżenie: uczeń podał ułamek dziesiętny, a wynik dokładny jest inny (ułamek zwykły, pierwiastek, π). Musi być dobrze zaokrąglony,
   z co najmniej 2 miejscami po przecinku i 2 cyframi znaczącymi. Gdy w bazie jest ułamek dziesiętny, liczy się tylko on (polecenie mogło kazać zaokrąglić). */
function nearNum(u,c){const m=String(u).match(/^[+-]?(\d+)\.(\d{2,})$/);if(!m||/^[+-]?\d+(\.\d+)?$/.test(c)||(m[1]+m[2]).replace(/^0+/,"").length<2)return false;
  const x=numVal(String(u).replace(/^\+/,"")),y=numVal(c);return x!==null&&y!==null&&Math.abs(x-y)<=.5*Math.pow(10,-m[2].length)+1e-9}
function nearOne(u,c){const b=normAns(c);return[normAns(u),normAns(u,true)].some(a=>nearNum(a,b)||sameIntervals(a,b,true))}
/* zapisy ucznia sprowadzane do jednego: <0;2> -> [0;2], „4 pierwiastki z 3” -> 4√3, „x=1 v x=2” -> „;”, „x≈0,33” -> „x=0,33” */
function tidyUser(s){return String(s).replace(/\\approx/g,"≈").replace(/pierwiast(?:ek|ki|ków)\s*(?:kwadratow\S*\s*)?(?:z(?=[\s\d(])\s*)?/gi,"√").replace(/\s+v\s+/g,";")
  .replace(/(^|[∪;,=∈]|\du|[\])>]\s*u|\bin)\s*<(?!=)\s*/gi,"$1[").replace(/\s*>(?=\s*($|[∪;,u]|lub\b|oraz\b))/gi,"]")
  .replace(/^(\s*\|?[a-z]{1,3}\|?(?:_?\w+)?\s*)≈/i,"$1=").replace(/≈.*$/,"")}
/* „-3,3” przy dwóch wynikach to -3 i 3, a „1,5,2” – 1,5 i 2 albo 1 i 5,2: wszystkie podziały na n części w miejscach przecinków bez spacji */
function readings(s,n){const U=answerItems(s);if(U.length>=n)return[U];
  const at=[];let d=0;for(let i=0;i<s.length;i++){if("([{".includes(s[i]))d++;else if(")]}".includes(s[i]))d--;else if(s[i]===","&&d<=0&&/\S/.test(s[i+1]||" "))at.push(i)}
  const out=[U];if(at.length>10)return out;
  for(let m=1;m<1<<at.length;m++){const x=s.split("");at.forEach((p,k)=>{if(m>>k&1)x[p]=";"});const r=answerItems(x.join(""));if(r.length===n)out.push(r)}
  return out}
function matchItems(U,C,same){
  if(U.length!==C.length||C.length<2)return false;
  const labs=new Set(C.map(c=>c.lab)),labOk=(u,c)=>!u.lab||!c.lab||u.lab===c.lab||labs.size===1&&u.lab.replace(/\d+$/,"")===c.lab;   // x1=…, x2=… przy „x=… lub x=…”
  if(U.every((u,i)=>labOk(u,C[i])&&same(u.val,C[i].val)))return true;
  /* dowolna kolejność – tylko gdy nie zmienia sensu (te same zmienne albo uczeń podał etykiety) */
  if(C.some(c=>c.pos))return false;
  if(labs.size>1&&U.some(u=>!u.lab))return false;
  const used=new Array(C.length).fill(false);
  const go=i=>{if(i===U.length)return true;for(let j=0;j<C.length;j++){if(used[j]||!labOk(U[i],C[j])||!same(U[i].val,C[j].val))continue;used[j]=true;if(go(i+1))return true;used[j]=false}return false};
  return go(0)}
/* główne porównanie wyniku wpisanego przez ucznia z wynikiem z bazy: "ok" | "near" (dobre przybliżenie zamiast wyniku dokładnego) | "" */
function answerVerdict(user,correct){
  user=tidyUser(user);if(!user.trim())return"";correct=String(correct).replace(/\s*\\approx[^$]*/g,"");
  if(sameOne(user,correct))return"ok";
  const C=answerItems(correct),R=C.length>1?readings(user,C.length):[];
  if(R.some(U=>matchItems(U,C,sameOne)))return"ok";
  const near=(u,c)=>sameOne(u,c)||nearOne(u,c);
  return nearOne(user,correct)||R.some(U=>matchItems(U,C,near))?"near":""}
const checkAnswer=(user,correct)=>answerVerdict(user,correct)==="ok";
/* PODGLĄD WPISYWANEGO WYNIKU („Odczytano: …”): zapis ucznia -> LaTeX, z tą samą kolejnością działań co w sprawdzaniu (1/2√3 = ½·√3).
   Nie zna poprawnej odpowiedzi, więc niczego nie zdradza (np. tego, że wyniki są dwa). null = nie da się odczytać. */
const TEX_FN={sin:"\\sin",cos:"\\cos",tg:"\\operatorname{tg}",tan:"\\operatorname{tg}",ctg:"\\operatorname{ctg}",log:"\\log",ln:"\\ln"},TEX_SYM={"π":"\\pi","∞":"\\infty","α":"\\alpha","β":"\\beta","γ":"\\gamma","°":"^{\\circ}","%":"\\%"},
  TEX_REL={"=":"=","<":"<",">":">","≤":"\\le ","≥":"\\ge ","∈":"\\in ","≠":"\\neq "},TEX_UNIT=/^(zł|cm|dm|mm|km|kg|mg|dag|ha)$/;
function texToks(s){
  s=s.replace(/<=/g,"≤").replace(/>=/g,"≥").replace(/!=/g,"≠").replace(/[−–—]/g,"-").replace(/[·⋅×∙]/g,"*").replace(/\+-/g,"±").replace(/²/g,"^2").replace(/³/g,"^3");
  const t=[],re=/(\s*)(\d+(?:[  ]\d{3})+(?![\d/])(?:[.,]\d+)?|\d+(?:[.,]\d+)?|[a-ząćęłńóśźż]+|[π∞αβγ°%√+\-*\/^()|=<>≤≥≠∈±])/giy;let m,at=0;
  while((m=re.exec(s))){at=re.lastIndex;const w=m[2];
    if(/^\d/.test(w))t.push({k:"n",v:w.replace(/\s/g,""),sp:!!m[1]});
    else if(/^[a-ząćęłńóśźż]/i.test(w)&&!/^[αβγ]$/.test(w)){const l=w.toLowerCase();
      if(l==="sqrt")t.push({k:"√"});else if(l==="pi")t.push({k:"s",v:"π"});else if(l==="inf")t.push({k:"s",v:"∞"});else if(TEX_FN[l])t.push({k:"f",v:l});
      else if(TEX_UNIT.test(l)||w.length>2&&!/^[A-Z]{3}$/.test(w)){if(/sqrt|pi|sin|cos|tg|log/.test(l)&&!/[ąćęłńóśźż]/.test(l)){const q=l.match(/sqrt|pi|sin|cos|ctg|tg|log|[a-z]/g);q.forEach(x=>t.push(x==="sqrt"?{k:"√"}:x==="pi"?{k:"s",v:"π"}:TEX_FN[x]?{k:"f",v:x}:{k:"l",v:x}))}else t.push({k:"w",v:w})}
      else for(const c of w)t.push({k:"l",v:c})}
    else if(TEX_SYM[w])t.push({k:"s",v:w});else t.push({k:w})}
  return/^\s*$/.test(s.slice(at))?t:null}
function texExpr(s){let lab="";const lb=s.match(/^\s*([a-z]{1,2})(?:_?(\d+)|_([a-z]{1,3}))\s*=(?=.)/i);if(lb){lab=lb[1]+"_{"+(lb[2]||lb[3])+"}=";s=s.slice(lb[0].length)}   // x1=…, a_1=…, P_b=…
  const t=texToks(s);if(!t||!t.length)return null;let i=0,bar=0;
  const bad=()=>{throw 0},is=(...k)=>i<t.length&&k.includes(t[i].k),num=v=>v.replace(/[.,]/,"{,}").replace(/^\d{5,}/,d=>d.replace(/\B(?=(\d{3})+$)/g,"\\,")),
    starts=()=>is("n","l","s","w","f","√","(")||is("|")&&!bar;
  const bare=a=>a.length===1&&a[0].p?a[0].p:a.map(x=>x.t).join("");
  function atom(){const x=t[i++];if(!x)bad();
    if(x.k==="n"){const a=t[i],b=t[i+1],c=t[i+2];   // liczba mieszana: 8 1/3
      if(a&&a.k==="n"&&a.sp&&b&&b.k==="/"&&c&&c.k==="n"&&+a.v<+c.v&&/^\d+$/.test(x.v+a.v+c.v)){i+=3;return{t:x.v+"\\frac{"+a.v+"}{"+c.v+"}"}}
      if(a&&a.k==="n")bad();return{t:num(x.v)}}
    if(x.k==="l")return{t:x.v};
    if(x.k==="w")return{t:"\\text{ "+x.v+"}"};
    if(x.k==="s"){if(x.v==="°"||x.v==="%")bad();return{t:TEX_SYM[x.v]+" "}}
    if(x.k==="("){const b=bar;bar=0;const e=sum();bar=b;if(!is(")"))bad();i++;return{t:"\\left("+e+"\\right)",p:e}}
    if(x.k==="|"){bar++;const e=sum();bar--;if(!is("|"))bad();i++;return{t:"\\left|"+e+"\\right|"}}
    if(x.k==="√"){const a=atom();return{t:"\\sqrt{"+(a.p||a.t)+"}"}}
    if(x.k==="f"){let pw="";if(is("^")){i++;const a=atom();pw="^{"+(a.p||a.t)+"}"}const a=power();return{t:TEX_FN[x.v]+pw+" "+a.t}}
    bad()}
  function power(){let a=atom();
    while(is("^")||t[i]&&t[i].k==="s"&&/[°%]/.test(t[i].v)){
      if(!is("^")){a={t:a.t+TEX_SYM[t[i++].v]};continue}
      i++;const neg=is("-");if(neg)i++;const e=atom();a={t:(/^\\(sqrt|frac)/.test(a.t)?"\\left("+a.t+"\\right)":a.t)+"^{"+(neg?"-":"")+(e.p||e.t)+"}"}}
    return a}
  function prod(){let out="",run=[power()];
    for(;;){
      if(is("/")){i++;const neg=is("-");if(neg)i++;const d=power();run=[{t:"\\frac{"+bare(run)+"}{"+(neg?"-":"")+(d.p||d.t)+"}"}]}
      else if(is("*")){i++;out+=run.map(x=>x.t).join("")+"\\cdot ";const neg=is("-");if(neg)i++;const d=power();run=[neg?{t:"(-"+d.t+")"}:d]}
      else if(starts()){const d=power(),l=run[run.length-1];if(/^\d/.test(d.t)&&/[\d}]$/.test(l.t))bad();run.push(d)}
      else return out+run.map(x=>x.t).join("")}}
  function sum(){let o="";if(is("-","+","±"))o+=t[i++].k.replace("±","\\pm ");o+=prod();
    while(is("+","-","±")){o+=t[i++].k.replace("±","\\pm ");o+=prod()}return o}
  try{let o=lab+sum();
    while(i<t.length){if(!TEX_REL[t[i].k])bad();o+=TEX_REL[t[i++].k]+sum()}
    return o}catch(e){return null}}
/* jeden wynik: wyrażenie albo punkt / przedział / suma przedziałów, także z nazwą (S=(1;2)) */
const texSplit=(s,sep)=>{const o=[""];let d=0;for(const c of s){if("([".includes(c))d++;else if(")]".includes(c))d--;if(!d&&sep.includes(c))o.push("");else o[o.length-1]+=c}return o};
function texPairs(s){const out=[];let d=0,a=0;
  for(let i=0;i<s.length;i++){if("([".includes(s[i])){if(!d++)a=i}else if(")]".includes(s[i])){if(--d)continue;
      const q=s.slice(a+1,i),semi=texSplit(q,";"),e=semi.length>1?semi:texSplit(q,",");if(e.length!==2&&!(semi.length===3))return null;
      const x=e.map(texExpr);if(x.includes(null))return null;out.push("\\left"+s[a]+x.join(";\\,")+"\\right"+s[i])}
    else if(!d&&!/[\s∪u]/i.test(s[i]))return null}
  return d||!out.length||texSplit(s,"∪uU").length!==out.length?null:out.join("\\cup ")}
function texItem(s){s=s.trim().replace(/\.$/,"");
  const m=s.match(/^(?:([a-z]{1,2})(?:_?(\d+))?\s*([=∈])|([a-z](?=\()))?\s*([(\[].*[)\]])$/i),p=m&&texPairs(m[5]);
  return p?(m[1]?m[1]+(m[2]?"_{"+m[2]+"}":"")+(m[3]==="="?"=":"\\in "):m[4]||"")+p:texExpr(s)}
function texAnswer(raw){const l=answerItems(texSplit(tidyUser(raw).replace(/,(?=\s*[^\s\d])/g,"\u0001"),"\u0001").join(";").replace(/\u0001/g,",")).map(x=>texItem(x.val));return l.length&&l.every(x=>x!==null)?l:null}
function previewHTML(raw){if(!String(raw).trim())return"";const l=texAnswer(raw),n=c=>raw.split(c).length-1;
  if(!l)return'<span class="pvx">'+(n("(")+n("[")!==n(")")+n("]")&&!/[<>]/.test(raw)?"Sprawdź nawiasy – któregoś brakuje.":/\d,\d+,\d/.test(raw)?"Nie wiem, który przecinek rozdziela liczby. Oddziel je średnikiem.":"Nie umiem jeszcze odczytać tego zapisu.")+"</span>";
  return"Odczytano: "+l.map(x=>"$"+x.replace(/</g,"\\lt ").replace(/>/g,"\\gt ")+"$").join(" <i>oraz</i> ")+(/^\s*[-−–]?\d+,\d+\s*$/.test(raw)?"<small>To jedna liczba. Kilka wyników oddziel średnikiem.</small>":"")}
let pvSeq=0,pvT=0;
/* telefon: miejsce na podgląd jest od razu (przyciski pod nim nie uciekają spod palca), a przy lukach podgląd staje pod linią z wypełnianą luką */
const PV_0='<div class="pvx">Tu zobaczysz, jak strona odczytała wynik.</div>',pvBox=blk=>!SET.pv?"":'<div class="pv" id="pv"'+(TOUCH&&!blk?">"+PV_0:" hidden>")+"</div>";
/* wzór składany jest obok i podmieniany dopiero gotowy – bez migania surowego LaTeX-a */
function showPreview(f,now){const box=$("pv");if(!box||!f)return;clearTimeout(pvT);const n=++pvSeq,blk=f.classList.contains("blk");
  if(TOUCH&&blk){const l=f.closest(".ln");if(l&&l.nextElementSibling!==box){l.after(box);box.hidden=true;clearMath(box);box.textContent=""}}
  if(f.disabled||!f.value.trim()){clearMath(box);box.hidden=f.disabled||!TOUCH||blk;box.innerHTML=box.hidden?"":PV_0;delete box.dataset.h;return}
  pvT=setTimeout(()=>{if(!box.isConnected||n!==pvSeq)return;const k=blk?+f.dataset.b+1:0,h=(k?"<b>Miejsce "+k+".</b> ":"")+previewHTML(f.value);
    if(h.includes("$")&&!(window.MathJax&&MathJax.typesetPromise))return;
    if(h===box.dataset.h&&!box.hidden&&box.children.length===1)return;   // ten sam odczyt (np. dopisana spacja) – bez składania od nowa
    const s=document.createElement("div");s.className="pvn";s.innerHTML=h;box.append(s);box.hidden=false;
    mjQueue=mjQueue.then(()=>{if(s.isConnected&&n===pvSeq&&h.includes("$"))return MathJax.typesetPromise([s])}).catch(()=>{}).then(()=>{
      if(n!==pvSeq){clearMath(s);s.remove();return}
      [...box.children].forEach(x=>{if(x!==s){clearMath(x);x.remove()}});s.className="";box.dataset.h=h;box.scrollLeft=box.scrollWidth})},now?0:TOUCH?300:180)}
const PV_IN="input#sIn,input#xIn,input.blk";
function bindPreview(){["input","focusin"].forEach(ev=>$("studyBody").addEventListener(ev,e=>{if(e.target.matches(PV_IN)&&(ev==="input"||e.target.classList.contains("blk")))showPreview(e.target)}))}
const NEAR_NO=" Zadanie nie jest zaliczone (tak masz w ustawieniach).",NEAR_TXT="Na maturze podaj wynik dokładny, chyba że polecenie każe zaokrąglić.";
function sameAnswer(user,correct){
  const b=normAns(correct);return[normAns(user),normAns(user,true)].some(a=>sameNorm(a,b))}
function sameNorm(a,b){if(!a)return false;if(a===b)return true;
  const x=numVal(a),y=numVal(b);return x!==null&&y!==null&&Math.abs(x-y)<=1e-9*Math.max(1,Math.abs(x),Math.abs(y))}

/* =====================================================================
   4. POSTĘP („Zrobione”): localStorage (bez kont; synchronizacja między urządzeniami – sekcja 7e)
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
/* sessionStorage: przeżywa odświeżenie strony, znika po zamknięciu karty lub aplikacji */
const sess={
  get(k){try{return JSON.parse(window.sessionStorage.getItem(k)||"{}")||{}}catch(e){return{}}},
  set(k,v){try{window.sessionStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let done=new Set(),storageOk=true,dbRef=null,dbReady=false,dbTimer=null;
function parseIds(raw){try{const a=JSON.parse(raw);return Array.isArray(a)?[...new Set(a.filter(x=>typeof x==="string"&&x))]:[]}catch(e){return[]}}
function loadDone(){
  let raw=store.get(DONE_KEY);
  if(raw===null){const old=LEGACY_DONE_KEYS.find(k=>store.get(k)!==null);
    if(old){done=new Set(parseIds(store.get(old)));if(saveDone())LEGACY_DONE_KEYS.forEach(k=>store.del(k))}return}
  done=new Set(parseIds(raw))}
function saveDone(){storageOk=store.set(DONE_KEY,JSON.stringify([...done]));return storageOk}
function saveRemote(){if(!dbRef||!dbReady)return;clearTimeout(dbTimer);dbTimer=setTimeout(()=>{dbRef.set({done:[...done],results,updated:Date.now()}).catch(()=>{})},400)}
function setDone(id,v){if(v)done.add(id);else done.delete(id);saveDone();saveRemote();syncMark("d:"+id)}
function isDone(id){return done.has(id)}
/* licznik liczy tylko id istniejących zadań (stare id z usuniętych zadań zostają w zapisie, ale nie zawyżają postępu) */
function doneCount(){let n=0;TASKS.forEach(t=>{if(done.has(t.id))n++});return n}
function updateProgress(){const n=doneCount(),rv=reviewTasks().length;
  $("goRev").textContent="Powtórz błędne zadania ("+rv+")";$("goRev").hidden=!rv;renderSections();
  $("prog").textContent="Zrobione: "+n+" / "+TASKS.length+(storageOk?"":" · uwaga: przeglądarka blokuje zapis, postęp zniknie po zamknięciu strony");
  $("pb").style.width=(100*n/TASKS.length)+"%"}
/* odświeża karty, liczniki i filtr „Status” po zmianie zbioru zrobionych z zewnątrz (reset, inna karta, konto) */
function refreshDoneUI(){
  if(F.status!==ALL){applyFilters();return}
  document.querySelectorAll("#list .card").forEach(c=>{const d=isDone(c.dataset.id);c.classList.toggle("dn",d);const i=c.querySelector(".chk input");if(i)i.checked=d});
  updateProgress()}
function loadFilters(){store.del(PREFS_KEY);store.del(START_KEY);const p=sess.get(FILT_KEY);
  const pick=(k,l)=>{if(l.includes(p[k]))F[k]=p[k]};
  pick("formula",FORMULAS);pick("core",CORE_F);pick("level",["podstawowy","rozszerzony"]);pick("kind",["zamknięte","otwarte","dowód"]);
  pick("diff",Object.keys(DIFF_RANK));pick("status",["do zrobienia","zrobione","do powtórki"]);pick("sheet",Object.keys(SHEETS));
  pick("section",SECTIONS);pick("topic",topicsOf(F.section));pick("sort",SORTS.map(s=>s[0]));
  if(typeof p.queryRaw==="string"){F.queryRaw=p.queryRaw;F.query=plain(p.queryRaw)}}
/* widok jednego zadania z linku (F.only) nie zastępuje zapisanych filtrów */
function oneText(){$("oneTxt").textContent=F.pr?"Wydruk nr "+F.pr.nr+" ("+F.pr.name+") – rozwiązania są pod zadaniami.":"Pokazano zadanie z linku."}
function saveFilters(){if(F.only||F.pr)return;const{query,only,pr,...f}=F;sess.set(FILT_KEY,f)}
/* wyniki: ostatnia próba każdego zadania; ok=0 -> lista „do powtórki” (dopóki nie zrobisz dobrze albo nie usuniesz) */
let results={};
function loadResults(){try{const r=JSON.parse(store.get(RES_KEY)||"{}");results=r&&typeof r==="object"&&!Array.isArray(r)?r:{}}catch(e){results={}}}
function saveResults(){store.set(RES_KEY,JSON.stringify(results));saveRemote()}
/* again=true: poprawka oceny tej samej próby (np. „inny zapis – zaliczam”), bez zwiększania liczby prób */
function putResult(id,ok,again){const r=results[id]||{n:0};r.ok=ok?1:0;if(!again)r.n=(r.n||0)+1;r.t=Date.now();delete r.skip;delete r.u;results[id]=r}
function recordResult(id,ok,again,exam){if(byId[id]&&aiExtra(byId[id]))return;   // zadania AI (niezatwierdzone) nie wchodzą do wyników ani powtórki
  putResult(id,ok,again);saveResults();syncMark("r:"+id);if(ok&&SET[exam?"doneX":"doneS"])markDone([id])}
/* oznacza kilka zadań jako zrobione (jeden zapis); lista pod otwartą nauką odświeża się dopiero po jej zamknięciu */
let doneDirty=false;
function markDone(ids){const l=ids.filter(id=>byId[id]&&!aiExtra(byId[id])&&!isDone(id));if(!l.length)return 0;
  l.forEach(id=>done.add(id));saveDone();saveRemote();syncMark(...l.map(id=>"d:"+id));if($("study").hidden)refreshDoneUI();else doneDirty=true;return l.length}
const inReview=id=>!!results[id]&&results[id].ok===0&&!results[id].skip;
const reviewTasks=()=>TASKS.filter(t=>inReview(t.id));
function bindDone(){
  /* zmiana w innej karcie przeglądarki */
  window.addEventListener("storage",e=>{if(e.key===DONE_KEY){done=new Set(parseIds(e.newValue||"[]"));refreshDoneUI()}
    if(e.key===RES_KEY){loadResults();updateProgress()}})}
/* postęp w działach: zrobione + skuteczność (ostatnia próba) w zakresie formuły i poziomu z filtrów */
function renderSections(){const el=$("secT");if(!el)return;
  const by={};TASKS.forEach(t=>{if(!(F.formula===ALL||t.formulas.includes(F.formula))||!(F.level===ALL||t.level===F.level))return;
    const s=by[t.section]||(by[t.section]={n:0,d:0,a:0,ok:0});s.n++;if(isDone(t.id))s.d++;const r=results[t.id];if(r){s.a++;if(r.ok)s.ok++}});
  const rows=Object.keys(by).map(sec=>{const s=by[sec];return{sec,...s,acc:s.a?s.ok/s.a:-1}})
    .sort((x,y)=>(x.acc<0)-(y.acc<0)||x.acc-y.acc||x.sec.localeCompare(y.sec,"pl"));
  const weak=rows.filter(r=>r.a>=3&&r.acc<0.6);
  $("secS").textContent="Postęp w działach"+(weak.length?" · słabe: "+weak.map(r=>r.sec).join(", "):"");
  el.innerHTML=rows.map(r=>{const w=r.a>=3&&r.acc<0.6,pc=Math.round(100*r.d/r.n);
    return'<button type="button" class="secr'+(w?" weak":"")+(F.section===r.sec?" cur":"")+'" data-sec="'+esc(r.sec)+'"><span class="sn">'+esc(r.sec)+(w?' <em>słaby dział</em>':"")+'</span>'
     +'<span class="sb" title="zrobione"><i style="width:'+pc+'%"></i></span><span class="sd">'+r.d+" / "+r.n+'</span>'
     +'<span class="sa'+(r.acc<0?"":r.acc<0.6?" lo":r.acc<0.8?" mid":" hi")+'" title="skuteczność: dobrze / sprawdzone">'+(r.acc<0?"—":Math.round(100*r.acc)+"% ("+r.ok+"/"+r.a+")")+"</span></button>"}).join("")}
async function initRemote(){try{
  if(typeof claude==="undefined"||!claude||!claude.use)return;
  const db=await claude.use("db"),user=await claude.use("user");if(!db||!user)return;const id=await user.id();if(!id)return;
  dbRef=db.doc("data/users/"+id+"/progress");const snap=await dbRef.get();
  if(snap.metadata&&snap.metadata.fromCache&&!snap.exists)return;
  if(snap.exists){const d=snap.data()||{};done=new Set(parseIds(JSON.stringify(d.done||[])));saveDone();
    if(d.results&&typeof d.results==="object"){results=Object.assign({},d.results,results);store.set(RES_KEY,JSON.stringify(results))}}
  dbReady=true;if(!snap.exists&&done.size)saveRemote();
  refreshDoneUI()
 }catch(e){}}

/* =====================================================================
   5. FILTRY, SORTOWANIE, LISTA ZADAŃ
   ===================================================================== */
const ALL="wszystkie";
const FORMULAS=["2023","2015"];
/* t.core (podstawa2023.json): zadanie (z obu formuł) poza podstawą programową 2023 („poza”) albo na jej granicy („granica”) */
const CORE_F=[ALL,"ukryj poza","tylko poza","na granicy"],CORE_L={poza:"Poza podstawą",granica:"Na granicy podstawy"};
const coreOk=t=>{const s=t.core?t.core.s:"";return F.core===CORE_F[1]?s!=="poza":F.core===CORE_F[2]?s==="poza":F.core===CORE_F[3]?s==="granica":true};
/* powód jest schowany, bo często podpowiada rozwiązanie: pokazuje go dopiero kliknięcie plakietki */
const coreBadge=t=>t.core?'<button type="button" class="bd cor '+t.core.s+'" data-core aria-expanded="false" title="Pokaż powód (może zawierać podpowiedź)">'+CORE_L[t.core.s]+"</button>":"",coreNote=t=>t.core?'<p class="corn" hidden><b>'+(t.core.s==="poza"?"Poza podstawą programową 2023.":"Na granicy podstawy programowej 2023.")+"</b> "+esc(t.core.w)+"</p>":"";
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-core]");if(!b)return;const n=b.closest(".bds").nextElementSibling,o=n.hidden;n.hidden=!o;b.setAttribute("aria-expanded",o);b.title=o?"Ukryj powód":"Pokaż powód (może zawierać podpowiedź)"});
const DEFAULT_FILTERS={formula:ALL,core:ALL,level:ALL,kind:ALL,diff:ALL,status:ALL,sheet:"",section:"",topic:"",query:"",queryRaw:"",sort:"new",only:"",pr:null};
let F={...DEFAULT_FILTERS},filtered=[],shown=0,rndKeys=null;
function seg(id,vals,cur,set,label){const el=$(id);el.innerHTML="";vals.forEach(v=>{const b=document.createElement("button");b.textContent=label?label(v):v;b.setAttribute("aria-pressed",Array.isArray(cur)?cur.includes(v):v===cur);b.onclick=()=>set(v);el.appendChild(b)})}
function fillSelect(el,vals,first,cur){el.innerHTML="";const o=document.createElement("option");o.value="";o.textContent=first;el.appendChild(o);vals.forEach(v=>{const p=document.createElement("option");p.value=v;p.textContent=v;el.appendChild(p)});el.value=cur||""}
function renderControls(){
  seg("fF",[ALL,...FORMULAS],F.formula,v=>{F.formula=v;applyFilters()},v=>v===ALL?v:"formuła "+v);
  seg("fC",CORE_F,F.core,v=>{F.core=v;applyFilters()});
  seg("fL",[ALL,"podstawowy","rozszerzony"],F.level,v=>{F.level=v;applyFilters()});
  seg("fP",[ALL,"zamknięte","otwarte","dowód"],F.kind,v=>{F.kind=v;applyFilters()});
  seg("fT",[ALL,"łatwe","średnie","trudne"],F.diff,v=>{F.diff=v;applyFilters()});
  seg("fS",[ALL,"do zrobienia","zrobione","do powtórki"],F.status,v=>{F.status=v;applyFilters()});
  const fa=$("fA");if(!fa.options.length){const o=document.createElement("option");o.value="";o.textContent="wszystkie arkusze";fa.appendChild(o);
    ["podstawowy","rozszerzony"].forEach(lv=>{const g=document.createElement("optgroup");g.label="Poziom "+lv;
      SHEET_LIST.filter(sh=>sh.level===lv).forEach(sh=>{const p=document.createElement("option");p.value=sh.k;p.textContent=sheetLabel(sh);g.appendChild(p)});fa.appendChild(g)})}
  fa.value=F.sheet;updExamBtn();
  fillSelect($("fD"),SECTIONS,"wszystkie działy",F.section);fillSelect($("fM"),topicsOf(F.section),"wszystkie tematy",F.topic);
  $("q").value=F.queryRaw;$("sortS").value=F.sort}
function statusOk(t){return F.status===ALL||(F.status==="do powtórki"?inReview(t.id):(F.status==="zrobione")===isDone(t.id))}
function matches(t){if(F.only)return t.id===F.only;if(F.pr)return F.pr.ord.has(t.id);return (F.formula===ALL||t.formulas.includes(F.formula))&&coreOk(t)&&(F.level===ALL||t.level===F.level)&&(F.kind===ALL||t.kind===F.kind)&&(F.diff===ALL||t.difficulty===F.diff)&&(!F.section||t.section===F.section)&&(!F.topic||t.topic===F.topic)
  &&statusOk(t)&&(!F.sheet||SHEETS[F.sheet].items.has(t.id))&&(!F.query||F.query.split(" ").every(w=>searchOf(t).includes(w)))}
function compare(a,b){if(F.pr)return F.pr.ord.get(a.id)-F.pr.ord.get(b.id);let r=0;const s=F.sort;
  if(F.sheet&&s!=="rnd"){const it=SHEETS[F.sheet].items;r=it.get(a.id).numKey-it.get(b.id).numKey;if(r)return r}
  if(s==="new")r=b.sheetKey-a.sheetKey;else if(s==="old")r=a.sheetKey-b.sheetKey;else if(s==="easy")r=DIFF_RANK[a.difficulty]-DIFF_RANK[b.difficulty]||a.points-b.points;
  else if(s==="hard")r=DIFF_RANK[b.difficulty]-DIFF_RANK[a.difficulty]||b.points-a.points;else if(s==="ptsd")r=b.points-a.points;else if(s==="ptsa")r=a.points-b.points;
  else if(s==="dz")r=a.section.localeCompare(b.section,"pl")||a.topic.localeCompare(b.topic,"pl");else if(s==="rnd")r=rndKeys[a.i]-rndKeys[b.i];
  return r||a.level.localeCompare(b.level)||a.sheetKey-b.sheetKey||a.numKey-b.numKey||a.i-b.i}
function applyFilters(){saveFilters();if(F.sort==="rnd"&&!rndKeys)rndKeys=TASKS.map(Math.random);if(F.sort!=="rnd")rndKeys=null;
  filtered=TASKS.filter(matches).sort(compare);shown=0;if(mjIO)mjIO.disconnect();mjBatch=[];setHTML($("list"),"");renderControls();showMore();$("oneBar").hidden=!F.only&&!F.pr;oneText();
  $("cnt").textContent="Znaleziono: "+filtered.length+" "+plural(filtered.length);updateProgress()}
/* PODOBNE ZADANIA: wspólne umiejętności (t.skills z umiejetnosci.json); rzadsza umiejętność waży więcej.
   Potem liczą się podobieństwo treści (wspólne słowa, dzięki temu w dużej grupie nie wracają ciągle te same zadania), poziom, trudność, typ i formuła; zrobione zadania spadają niżej. Słabsze dopasowania (poniżej połowy najlepszego)
   tylko uzupełniają listę do SIM_FILL, więc bywa krótsza niż SIM_MAX. Pomijane: zadania rozszerzone przy podstawowych, niemal identyczne zadania (t.same) i części tego samego zadania.
   Żeby nie podpowiadać samych najnowszych arkuszy, take() miesza lata: do 2022 i od 2023 (najwyżej 2 z 3 i 3 z 5 z jednej grupy, o ile druga ma zadanie tego samego poziomu, niewiele słabsze).
   Gdy zadań CKE, które dobrze pasują (sim od .5), jest mniej niż SIM_FILL, listę uzupełniają do tej liczby zadania ułożone przez AI (AI_TASKS), a dopiero potem słabsze dopasowania z arkuszy.
   Pod zadaniem widać najpierw SIM_SHOW zadań, resztę odsłania przycisk „Pokaż jeszcze”; na telefonie widać jedno zadanie naraz (‹ 1 z 5 ›). Wzory w ukrytych składają się dopiero po odsłonięciu. */
const SIM_MAX=5,SIM_STUDY=3,SIM_FILL=3,SIM_SHOW=3,skillN={};
TASKS.forEach(t=>(t.skills||[]).forEach(s=>{skillN[s]=(skillN[s]||0)+1}));
const skillW=s=>1/Math.sqrt(skillN[s]);
const sib=x=>x.sibKey||(x.sibKey=x.level+"|"+x.sheet+"|"+x.number.split(".")[0]),
  simOk=(t,x)=>x!==t&&!!x.skills&&(t.level==="rozszerzony"||x.level===t.level)&&x.skills.some(s=>t.skills.includes(s))&&!(t.same||[]).includes(x.id)&&sib(x)!==sib(t);
const simWords={},wordsOf=t=>simWords[t.id]||(simWords[t.id]=new Set(t.question.replace(/\[\[FIG:[^\]]*\]\]/g," ").toLowerCase().match(/[a-ząćęłńóśźż]{2,}|\^|\d+/g)||[])),
  textSim=(a,b)=>{const x=wordsOf(a),y=wordsOf(b);let n=0;x.forEach(w=>{if(y.has(w))n++});return n/(x.size+y.size-n||1)};
function similarTo(t,max,skip){const own=t.skills||[],tot=own.reduce((a,s)=>a+skillW(s),0);
  const rank=pool=>!own.length?[]:pool.filter(x=>simOk(t,x)&&!(skip&&skip.has(x.id))).map(x=>{
    const why=own.filter(s=>x.skills.includes(s)),sim=why.reduce((a,s)=>a+skillW(s),0)/tot;
    return{t:x,why,sim,sc:sim+textSim(t,x)*.4+(x.level===t.level?.3:0)+(x.difficulty===t.difficulty?.15:0)+(x.type===t.type?.1:0)+(x.formulas.some(f=>t.formulas.includes(f))?.05:0)-(isDone(x.id)?.5:0)-(x.core&&x.core.s==="poza"&&!(t.core&&t.core.s==="poza")?.3:0)}}).filter(x=>x.why.length);
  const c=rank(TASKS),best=Math.max(0,...c.map(x=>x.sim));c.sort((a,b)=>b.sc-a.sc||b.t.sheetKey-a.t.sheetKey||a.t.i-b.t.i);
  const out=[],era=x=>x.t.sheetKey<202300,take=(l,n)=>{l=l.slice();while(l.length&&out.length<n){const a=l[0],full=out.filter(y=>!y.t.ai&&era(y)===era(a)).length>=(out.length<3?2:3),
    j=full?l.findIndex(x=>era(x)!==era(a)&&x.t.level===a.t.level&&x.sim>=a.sim*.7):0,x=l.splice(Math.max(0,j),1)[0];if(!out.some(y=>(y.t.same||[]).includes(x.t.id)||sib(y.t)===sib(x.t)))out.push(x)}};
  const good=c.filter(x=>x.sim>=.5),ai=good.length<SIM_FILL?rank(AI_TASKS).filter(x=>x.sim>=.4).sort((a,b)=>b.sc-a.sc||a.t.i-b.t.i):[];
  if(ai.length){take(good,max);out.push(...ai.slice(0,Math.max(0,Math.min(SIM_FILL,max)-out.length)))}
  take(c.filter(x=>x.sim>=best/2),max);
  take(c.filter(x=>x.sim<best/2&&x.sim>=.15),Math.min(max,SIM_FILL));
  return out}
const simCache={},hasSimilar=t=>!!t.skills&&(simCache[t.id]!==undefined?simCache[t.id]:(simCache[t.id]=TASKS.some(x=>simOk(t,x))||similarTo(t,1).length>0));
const simHTML=(x,i)=>'<div class="simi'+(i?"":" on")+(i<SIM_SHOW?"":" simr")+'"><p class="simy">'+(x.why.length>1?"wspólne: ":"też: ")+esc(x.why.join(" · "))+"</p>"+cardHTML(x.t,true)+"</div>",
  simNav=n=>n<2?"":'<div class="simn"><button data-simn="-1" disabled aria-label="Poprzednie podobne zadanie">‹</button><span aria-live="polite">1 z '+n+'</span><button data-simn="1" aria-label="Następne podobne zadanie">›</button></div>';
function toggleSimilar(b){const c=b.closest(".card"),old=c.nextElementSibling;
  if(old&&old.classList.contains("sim")){clearMath(old);old.remove();b.setAttribute("aria-expanded","false");return}
  const l=similarTo(byId[c.dataset.id],SIM_MAX),w=document.createElement("section");w.className="sim";w.setAttribute("aria-label","Podobne zadania");
  w.innerHTML='<div class="simh"><b>Podobne zadania<span class="simc"> ('+l.length+')</span></b>'+simNav(l.length)+'<button class="lnk" data-simx>Zwiń</button></div>'+l.map(simHTML).join("")+(l.length>SIM_SHOW?'<button class="simm" data-simm>Pokaż jeszcze '+(l.length-SIM_SHOW)+"</button>":"")+simNav(l.length)+'<button class="lnk simz" data-simx>Zwiń podobne zadania</button>';
  c.after(w);b.setAttribute("aria-expanded","true");lazyTypeset([...w.querySelectorAll(".card")])}
function moreSimilar(b){const w=b.closest(".sim"),k=w.children[1+SIM_SHOW].querySelector(".chk input");w.classList.add("all");k.focus({preventScroll:true})}
function stepSimilar(b){const w=b.closest(".sim"),l=[...w.querySelectorAll(".simi")],i=l.findIndex(x=>x.classList.contains("on"))+ +b.dataset.simn;if(!l[i])return;
  l.forEach((x,k)=>x.classList.toggle("on",k===i));w.querySelectorAll(".simn").forEach(n=>{n.children[0].disabled=i===0;n.children[1].textContent=(i+1)+" z "+l.length;n.children[2].disabled=i===l.length-1});
  w.scrollIntoView({block:"start"})}
function closeSimilar(w){const c=w.previousElementSibling,b=c.querySelector("[data-sim]");toggleSimilar(b);b.focus({preventScroll:true});if(c.getBoundingClientRect().bottom<80)c.scrollIntoView({block:"nearest"})}
function cardHTML(t,inSim){
  const dn=isDone(t.id),tabs=[],src=(F.sheet&&SHEETS[F.sheet].items.get(t.id))||{sheet:t.sheet,number:t.number,page:t.page},rv=inReview(t.id);
  if(t.type!=="proof")tabs.push('<details><summary>Wynik</summary><div class="ans">'+answerHTML(t)+"</div></details>");
  tabs.push('<details><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+"</div></details>");
  return '<article class="card'+(dn?" dn":"")+'" data-id="'+esc(t.id)+'"><header class="ch"><div>'+(F.pr&&!inSim&&F.pr.num.has(t.id)?'<span class="nr prn">Na wydruku: '+esc(F.pr.num.get(t.id))+'</span>':"")+'<span class="nr">'+(t.ai?"Zadanie dodatkowe</span>":'Zadanie '+esc(src.number)+'</span><span class="src">'+esc(src.sheet)+" · s. "+src.page+"</span>"+alsoHTML(t,src.sheet))+"</div>"
   +'<label class="chk"><input type="checkbox"'+(dn?" checked":"")+"> Zrobione</label></header>"
   +aiNote(t)+'<div class="bds">'+(t.ai?"":'<span class="bd">'+esc(formulaLabel(t))+"</span>")+'<span class="bd">'+t.level+'</span><span class="bd">'+t.difficulty+'</span><span class="bd">'+t.kind+'</span><span class="bd">'+esc(t.section)+'</span><span class="bd">'+esc(t.topic)+'</span><span class="bd">'+t.points+" pkt</span>"+coreBadge(t)+(rv?'<span class="bd rv">do powtórki</span>':"")+"</div>"+coreNote(t)
   +sibsHTML(t,src.sheet)+'<div class="d">'+questionHTML(t)+"</div>"+tabs.join("")+'<div class="foot">'+(!inSim&&hasSimilar(t)?'<button class="simb" data-sim aria-expanded="false">Podobne zadania</button>':"")+(rv?'<button class="lnk" data-unrev="'+esc(t.id)+'">Usuń z powtórki</button>':"")+(aiExtra(t)?"":pickHTML(t)+'<button class="lnk" data-link="'+esc(t.id)+'">Kopiuj link</button>')+(EDIT.on&&!t.pryw?(()=>{const n=reportsOf(t.id).length;return(n?'<span class="etg rp">zgłoszenia: '+n+"</span>":"")+'<button class="lnk" data-edit="'+esc(t.id)+'">Edytuj</button>'})():"")+(t.pryw?"":'<button class="lnk" data-report="'+esc(t.id)+'">Zgłoś błąd</button>')+'</div></article>'}
function showMore(){
  const sl=filtered.slice(shown,shown+PAGE_SIZE);
  if(!sl.length&&!shown){$("list").innerHTML='<div class="empty">Brak zadań dla tych filtrów.</div>'}
  else{const w=document.createElement("div");w.innerHTML=sl.map(t=>cardHTML(t)).join("");$("list").appendChild(w);lazyTypeset([...w.children])}
  shown+=sl.length;const b=$("more");b.hidden=shown>=filtered.length;b.textContent="Pokaż więcej ("+Math.min(PAGE_SIZE,filtered.length-shown)+" z "+(filtered.length-shown)+" pozostałych)"}
function bindList(){
  $("more").onclick=showMore;
  $("list").addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open&&!d.dataset.t){d.dataset.t=1;typeset(d)}},true);
  $("list").addEventListener("change",e=>{if(e.target.type!=="checkbox")return;const c=e.target.closest(".card");setDone(c.dataset.id,e.target.checked);const on=e.target.checked;if(on)dayAdd([c.dataset.id],2);else dayDel(c.dataset.id);
    document.querySelectorAll('#list .card[data-id="'+CSS.escape(c.dataset.id)+'"]').forEach(x=>{x.classList.toggle("dn",on);x.querySelector(".chk input").checked=on});updateProgress()});
  $("list").addEventListener("click",e=>{const sb=e.target.closest("[data-sim]");if(sb){toggleSimilar(sb);return}const sn=e.target.closest("[data-simn]");if(sn){stepSimilar(sn);return}const sm=e.target.closest("[data-simm]");if(sm){moreSimilar(sm);return}const sx=e.target.closest("[data-simx]");if(sx){closeSimilar(sx.closest(".sim"));return}
    const pt=e.target.closest("[data-part]");if(pt){showPart(pt);return}
    const pb=e.target.closest("[data-pfc] button");if(pb){pfCardClick(pb);return}const lk=e.target.closest("[data-link]");if(lk){const u=taskLink(lk.dataset.link);copyText(u).then(ok=>{lk.textContent=ok?"Skopiowano link":"Link: "+u;setTimeout(()=>{lk.textContent="Kopiuj link"},ok?2000:8000)});return}
    const ur=e.target.closest("[data-unrev]");if(ur){const r=results[ur.dataset.unrev];if(r){r.skip=1;r.u=Date.now();saveResults();syncMark("r:"+ur.dataset.unrev)}if(F.status==="do powtórki")applyFilters();else{redrawCard(ur.closest(".card"));updateProgress()}return}
    const b=e.target.closest("[data-report]");if(b)openReport(b.dataset.report);const ed=e.target.closest("[data-edit]");if(ed)openEditor(ed.dataset.edit)});
  let qt;$("q").addEventListener("input",e=>{clearTimeout(qt);const v=e.target.value;if(v.trim()==="#prywatne"){e.target.value="";F.query=F.queryRaw="";applyFilters();openPryw();return}qt=setTimeout(()=>{F.query=plain(v);F.queryRaw=v;applyFilters()},220)});
  $("fD").onchange=e=>{F.section=e.target.value;F.topic="";applyFilters()};$("fA").onchange=e=>{F.sheet=e.target.value;applyFilters()};$("fM").onchange=e=>{F.topic=e.target.value;applyFilters()};
  const so=$("sortS");SORTS.forEach(s=>{const o=document.createElement("option");o.value=s[0];o.textContent=s[1];so.appendChild(o)});so.onchange=e=>{F.sort=e.target.value;rndKeys=null;applyFilters()};
  $("rst").onclick=()=>{F={...DEFAULT_FILTERS};rndKeys=null;clearHash();applyFilters()};
  $("oneAll").onclick=()=>{F={...DEFAULT_FILTERS};clearHash();applyFilters()};
  $("secT").addEventListener("click",e=>{const b=e.target.closest("[data-sec]");if(!b)return;F.section=F.section===b.dataset.sec?"":b.dataset.sec;F.topic="";F.only="";F.pr=null;applyFilters();
    $("cnt").scrollIntoView({behavior:"smooth",block:"start"})});
  window.addEventListener("hashchange",applyHash)}
/* link do zadania: …/index.html#z=<id> */
const taskLink=id=>location.href.split("#")[0]+"#z="+encodeURIComponent(id);
function clearHash(){if(location.hash){try{history.replaceState(null,"",location.pathname+location.search)}catch(e){location.hash=""}}}
function applyHash(){const m=location.hash.match(/^#z=(.+)$/);if(!m)return false;let id="";try{id=decodeURIComponent(m[1])}catch(e){}
  if(!byId[id]||aiExtra(byId[id]))return false;F={...DEFAULT_FILTERS,only:id};applyFilters();
  setTimeout(()=>{const c=document.querySelector('#list [data-id="'+CSS.escape(id)+'"]');if(c)c.scrollIntoView({block:"start"})},50);return true}
function redrawCard(c){const w=document.createElement("div"),b=c.querySelector('[data-sim][aria-expanded="true"]');w.innerHTML=cardHTML(byId[c.dataset.id],!!c.closest(".sim"));const n=w.firstChild;
  if(b){const nb=n.querySelector("[data-sim]");if(nb)nb.setAttribute("aria-expanded","true")}clearMath(c);c.replaceWith(n);typeset(n);return n}
/* przycisk 18.1 / 18.2 na karcie: druga część wchodzi w miejsce tej karty, przyciski zostają pod palcem */
function showPart(b){const c=b.closest(".card"),id=b.dataset.part,y=b.getBoundingClientRect().top,w=c.nextElementSibling;if(!byId[id]||id===c.dataset.id)return;
  if(w&&w.classList.contains("sim")){clearMath(w);w.remove();c.querySelector("[data-sim]").setAttribute("aria-expanded","false")}   // podobne dotyczyły poprzedniej części
  c.dataset.id=id;const n=redrawCard(c),nb=n.querySelector('[data-part="'+CSS.escape(id)+'"]');n.classList.add("mjw");mjQueue.then(()=>n.classList.remove("mjw"));   // bez mignięcia surowych wzorów
  if(nb){scrollBy({top:nb.getBoundingClientRect().top-y,behavior:"instant"});nb.focus({preventScroll:true})}}
async function copyText(txt){try{await navigator.clipboard.writeText(txt);return true}catch(e){
  const a=document.createElement("textarea");a.value=txt;a.style.position="fixed";a.style.opacity="0";document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand("copy")}catch(x){}a.remove();return ok}}

/* =====================================================================
   6. ZGŁASZANIE BŁĘDÓW (Web3Forms + kopiowanie)
   ===================================================================== */
let reportTask=null,reportFrom=null;
function reportText(t,when){return["ZGŁOSZENIE BŁĘDU W ZADANIU","ID zadania: "+t.id,"Data zgłoszenia: "+(when||new Date().toISOString()),"Arkusz: "+t.sheet+" ("+t.level+")","Numer zadania: "+t.number,"Strona PDF arkusza: "+t.page,"Kategoria: "+$("rpCat").value,"Opis: "+($("rpDesc").value.trim()||"(brak opisu)"),"","Aktualna treść zadania (question):",t.question+(t.options?"\n"+["A","B","C","D"].map(k=>k+". "+t.options[k]).join("\n"):"")].join("\n")}
function setStatus(msg,cls){const s=$("rpSt");s.textContent=msg;s.className="st "+(cls||"")}
function openReport(id){if(byId[id].pryw)return;reportFrom=document.activeElement;reportTask=byId[id];const t=reportTask;
  $("rpPrev").innerHTML="<b>ID:</b> "+esc(t.id)+"<br><b>Arkusz:</b> "+esc(t.sheet)+" · <b>zadanie:</b> "+esc(t.number)+" · <b>strona PDF:</b> "+t.page;
  const c=$("rpCat");c.innerHTML="";REPORT_CATEGORIES.forEach(x=>{const o=document.createElement("option");o.textContent=x;c.appendChild(o)});
  $("rpDesc").value="";setStatus("");$("rpSend").disabled=false;$("rpBg").hidden=false;$("rpDesc").focus()}
function closeReport(){$("rpBg").hidden=true;reportTask=null;if(reportFrom&&reportFrom.isConnected)reportFrom.focus({preventScroll:true});reportFrom=null}
async function sendReport(){
  const t=reportTask;if(!t||t.pryw)return;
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
   7. TRYB NAUKI (losowanie w oknie „Ucz się”: zamknięte, otwarte, dowody)
   ===================================================================== */
let S=null;
function shuffled(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function startStudy(list){loadSolutions();stopExam();HV=false;S={list,i:0,res:[],answered:false};$("study").hidden=false;document.body.style.overflow="hidden";renderStudy()}
function closeStudy(){stopExam();HV=false;$("study").hidden=true;document.body.style.overflow="";S=null;$("study").scrollTop=0;if(doneDirty){doneDirty=false;refreshDoneUI()}else updateProgress();if(F.status==="do powtórki")applyFilters()}
function head(){const n=S.list.length;return'<div class="shd"><b>Tryb nauki · zadanie '+(S.i+1)+" / "+n+'</b><button id="sExit">Zakończ</button></div><div class="sbar"><i style="width:'+(100*S.i/n)+'%"></i></div>'}
const studyRep=t=>t.pryw?"":'<div class="foot"><button class="lnk" data-report="'+esc(t.id)+'">Zgłoś błąd w zadaniu</button></div>';
function renderStudy(){
  if(S.i>=S.list.length){return renderSummary()}
  const t=S.list[S.i],bl=blankParts(t);S.answered=false;S.fin=S.ai=null;
  let h=head()+'<div class="card">'+aiNote(t)+'<div class="bds" style="margin:'+(t.ai?"8px":"0")+' 0 8px"><span class="bd">'+t.level+'</span><span class="bd">'+t.difficulty+'</span><span class="bd">'+t.kind+'</span><span class="bd">'+esc(t.section)+'</span><span class="bd">'+t.points+" pkt</span>"+coreBadge(t)+"</div>"+coreNote(t)
   +'<div class="d" style="margin-top:6px">'+(pfParts(t)?questionHTML(t,"data-pf"):rich(t.question,bl&&!bl.below?k=>blankHTML(bl,k):null)+(t.type==="abcd"?"":optionsHTML(t)))+"</div>";
  if(t.type==="abcd"){h+=["A","B","C","D"].map(k=>'<button class="optb" data-opt="'+k+'"><b>'+k+".</b><span>"+(t.options?esc(t.options[k]):"(zobacz rysunek w treści)")+"</span></button>").join("")}
  else if(t.type==="pf"){const n=t.answer.split(",").length;if(!pfParts(t))for(let k=0;k<n;k++)h+='<div class="pfr"><span>Stwierdzenie '+(k+1)+':</span><div class="seg" data-pf="'+k+'"><button data-v="P" aria-pressed="false">P</button><button data-v="F" aria-pressed="false">F</button></div></div>';h+='<div class="btns"><button class="pri" id="sCheck">Sprawdź</button></div>'}
  else if(t.type==="open"&&bl){h+=blankHint(bl)+(bl.letters?"":pvBox(true)+'<div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-ins="'+i+'">'+esc(b[0])+"</button>").join("")+"</div>")+'<div class="btns"><button class="pri" id="sCheck">Sprawdź</button><button id="sSkip">Nie wiem</button></div>'}
  else if(t.type==="open"){h+='<input type="text" class="sinp" id="sIn" placeholder="Wpisz wynik, np. 3/4 lub √3 lub (-2,5)" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">'+pvBox()+'<div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-ins="'+i+'">'+esc(b[0])+"</button>").join("")+'</div>'+aiField('<textarea class="sinp swk" id="sWork" rows="4" placeholder="'+aiHint("wskaże błąd albo poprowadzi dalej")+'" autocapitalize="off" spellcheck="false"></textarea>')+aiPrivHTML()+'<div class="btns"><button class="pri" id="sCheck">Sprawdź</button><button id="sSkip">Nie wiem</button></div>'}
  else if(t.type==="proof"){h+=aiField('<textarea class="sinp swk" id="sWork" rows="4" placeholder="Wpisz swój dowód (lub to, do czego udało się dojść) – AI go oceni; możesz też porównać sam z rozwiązaniem" autocapitalize="off" spellcheck="false"></textarea>')+'<div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-ins="'+i+'">'+esc(b[0])+"</button>").join("")+'</div>'+aiPrivHTML()+'<div class="btns"><button class="pri" id="sAi">Oceń z AI</button></div><details id="sSol"><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+'</div></details><div class="btns"><button data-self="1">Zrobiłem(am) zadanie</button><button data-self="0">Nie zrobiłem(am)</button></div>'}
  else{h+='<details id="sSol"><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+'</div></details><div class="btns"><button class="pri" data-self="1">Zrobiłem(am) zadanie</button><button data-self="0">Nie zrobiłem(am)</button></div>'}
  h+='<div id="sFb"></div>'+studyRep(t)+"</div>";setHTML($("studyBody"),h);typeset($("studyBody"));$("study").scrollTop=0;if(t.type==="open"||t.type==="proof")aiCheck();const inp=$("sIn")||document.querySelector("#studyBody .blk");if(inp&&!TOUCH)inp.focus({preventScroll:true})}
function finishItem(ok,fbHTML,near){
  const t=S.list[S.i];S.answered=true;if(!S.rs){S.res.push({t,ok});recordResult(t.id,ok);if(!(S.fin&&S.fin.skip))dayAdd([t.id])}   // S.rs – odtwarzanie po odświeżeniu
  document.querySelectorAll("#studyBody .card>.btns").forEach(b=>b.hidden=true);pvSeq++;if($("pv"))$("pv").hidden=true;
  const sim=similarTo(t,SIM_STUDY,new Set(S.list.map(x=>x.id)));S.sim=sim.map(x=>x.t);
  $("sFb").innerHTML='<div class="fb '+(near?"near":ok?"good":"bad")+'">'+fbHTML+'</div>'+(t.type==="proof"?"":'<details'+(SET.sol?" open":"")+'><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+"</div></details>")
   +'<div class="btns"><button class="pri" id="sNext">'+(S.i+1>=S.list.length?"Zobacz podsumowanie":"Dalej")+"</button>"+(sim.length?'<button id="sSim"'+(ok?"":' class="simw"')+">Poćwicz podobne ("+sim.length+")</button>":"")+"</div>";typeset($("sFb"));$("sNext").focus({preventScroll:true})}
function checkAbcd(k){const t=S.list[S.i],good=t.answer.trim();S.fin={k:"abcd",v:k};
  document.querySelectorAll(".optb").forEach(b=>{b.disabled=true;if(b.dataset.opt===good)b.classList.add("good");else if(b.dataset.opt===k)b.classList.add("bad")});
  finishItem(k===good,k===good?"Dobrze! Poprawna odpowiedź: <b>"+good+"</b>.":"Niepoprawnie. Poprawna odpowiedź: <b>"+good+"</b>.")}
function checkPf(){const t=S.list[S.i],want=t.answer.split(",").map(x=>x.trim()),got=[...document.querySelectorAll("[data-pf]")].map(g=>{const b=g.querySelector('[aria-pressed="true"]');return b?b.dataset.v:""});
  if(got.some(x=>!x)){alert("Zaznacz P lub F przy każdym stwierdzeniu.");return}S.fin={k:"pf"};
  const ok=got.every((v,i)=>v===want[i]);document.querySelectorAll("#sCheck").forEach(b=>b.disabled=true);document.querySelectorAll("tr[data-pf]").forEach((r,k)=>{r.classList.add(got[k]===want[k]?"good":"bad");r.querySelectorAll("button").forEach(x=>x.disabled=true)});
  finishItem(ok,(ok?"Dobrze! ":"Niepoprawnie. ")+"Poprawne odpowiedzi: "+pfAnswerHTML(t))}
function checkBlanks(skip){const t=S.list[S.i],bl=blankParts(t),ins=[...document.querySelectorAll("#studyBody .blk")],vals=ins.map(i=>i.value),good=blankScore(t,vals),c=good.filter(Boolean).length,near=!skip&&isNear(t,vals),ok=!skip&&(near?SET.near:c===good.length);
  ins.forEach((i,k)=>{i.disabled=true;if(!skip)i.classList.add(good[k]?"good":near?"near":"bad")});document.querySelectorAll("#sCheck,#sSkip,[data-ins]").forEach(b=>b.disabled=true);
  let fb=(near?"<b>Prawie!</b> Dobre wartości, ale podane w przybliżeniu. "+NEAR_TXT+(ok?"":NEAR_NO)+" ":ok?"Dobrze! ":skip?"":"Poprawnie: "+c+" z "+good.length+". ")+"Poprawne odpowiedzi: "+(bl.any?"(w dowolnej kolejności)":"")+partsHTML(bl,bl.parts.map(x=>partHTML(bl,x)));
  if(!ok&&!skip&&!bl.letters)fb+='<div class="ovr">Jeśli to te same wartości, tylko zapisane inaczej:<button id="sOverride">To samo, tylko inny zapis – zaliczam</button></div>';
  finishItem(ok,fb,near)}
function selfCheck(ok){S.fin={k:"self",ok};document.querySelectorAll("[data-self]").forEach(x=>x.disabled=true);finishItem(ok,ok?"Zaliczone.":"Do powtórki – rozwiązanie zobaczysz w podsumowaniu.")}
function overrideUI(){const b=$("sOverride");document.querySelector("#sFb .fb").className="fb good";if(b)b.closest(".ovr").innerHTML="Zaliczone – inny zapis tego samego wyniku."}
function checkOpen(skip){S.fin={k:"open",skip};if(blankParts(S.list[S.i])){checkBlanks(skip);return}const t=S.list[S.i],v=$("sIn").value;const vd=skip?"":answerVerdict(v,t.answer),near=vd==="near",ok=near?SET.near:!!vd;
  $("sIn").disabled=true;document.querySelectorAll("#sCheck,#sSkip").forEach(b=>b.disabled=true);   // przyciski matematyczne dalej działają w polu rozwiązania
  let fb=near?"<b>Prawie!</b> Dobra wartość, ale to przybliżenie. Dokładny wynik: ":ok?"Dobrze! Wynik: ":(skip?"Poprawny wynik: ":"Niepoprawnie (lub inny zapis). Poprawny wynik: ");
  const al=answerLines(t.answer).split("\n");
  fb+=al.length>1?rich(al.join("\n")):'<span class="ln">'+esc(t.answer.indexOf("$")>=0?t.answer:"$"+t.answer+"$")+"</span>";
  if(!ok&&!skip)fb+='<div class="ovr">Twój wynik: <b>'+esc(v||"(pusto)")+'</b>. Jeśli to ta sama wartość, tylko zapisana inaczej:<button id="sOverride">To samo, tylko inny zapis – zaliczam</button></div>';
  if(near)fb+='<div class="nrt">'+NEAR_TXT+(ok?"":NEAR_NO)+"</div>";
  if(!ok)fb+=aiBarHTML(!!(String($("sWork").value).trim()||String(v).trim()));
  finishItem(ok,fb,near)}
function insertMath(i,id){const inp=id&&id.nodeType?id:$(id||"sIn"),b=MATH_BUTTONS[i],s=inp.selectionStart,e=inp.selectionEnd;inp.value=inp.value.slice(0,s)+b[1]+inp.value.slice(e);const p=s+b[1].length-b[2];inp.focus();inp.setSelectionRange(p,p);if(inp.matches(PV_IN))showPreview(inp)}
function renderSummary(){
  const good=S.res.filter(r=>r.ok).length,left=S.res.filter(r=>r.ok&&!aiExtra(r.t)&&!isDone(r.t.id)).length,bad=S.res.filter(r=>!r.ok);
  let h='<div class="shd"><b>Podsumowanie</b><button id="sExit">Zamknij</button></div><div class="sum">Dobrze zrobione: '+good+" / "+S.res.length+"</div>"+(SET.goal?'<p class="xmeta">'+goalText()+"</p>":"");
  h+='<div class="btns" style="margin:0 0 14px"><button class="pri" id="sAgain"'+(bad.length?"":" disabled")+'>Powtórz błędne ('+bad.length+')</button><button id="sMark"'+(left?"":" disabled")+'>'+(good&&!left?"Poprawne są już zrobione":"Oznacz poprawne jako zrobione")+"</button></div>";
  if(!bad.length)h+='<p>Wszystkie zadania zaliczone. Świetnie!</p>';
  else{h+="<h3>Do powtórki</h3>";bad.forEach(r=>{const t=r.t;
    h+='<div class="card"><div class="ch"><div><span class="nr">Zadanie '+esc(t.number)+'</span><span class="src">'+esc(t.sheet)+"</span></div></div><div class=\"d\">"+rich(t.question)+optionsHTML(t)+"</div>"
     +(t.type==="proof"?"":'<div class="ans"><b>Odpowiedź:</b> '+answerHTML(t)+"</div>")+'<details open><summary>Rozwiązanie</summary><div class="ans">'+solutionHTML(t)+"</div></details>"+studyRep(t)+"</div>"})}
  setHTML($("studyBody"),h);typeset($("studyBody"));$("study").scrollTop=0}
function bindStudy(){initHist();addEventListener("online",aiRetryNet);document.addEventListener("visibilitychange",aiRetryNet);addEventListener("storage",e=>{if(e.key===HIST_KEY||e.key===null)histMem=null});
  addEventListener("resize",()=>{if(HV&&!X)document.querySelectorAll("#studyBody .hch").forEach(el=>{const lv=el.dataset.lv;if(el.clientWidth===el._w)return;drawTrend(el,loadHist().filter(x=>sheetOf(x).level===lv).sort(histCmp),lv)})});
  $("goRev").onclick=()=>{const l=reviewTasks();if(l.length)startStudy(shuffled(l))};
  $("goRes").onclick=()=>{X=loadExam();if(X)openExam();else updExamBtn()};
  bindPreview();
  $("studyBody").addEventListener("input",e=>{if(!X||X.done)return;
    if(e.target.id==="xIn"){X.ans[X.ids[X.i]]=e.target.value;saveExamSoon();markNav()}
    else if(e.target.id==="xWork"){(X.work||(X.work={}))[X.ids[X.i]]=e.target.value;saveExamSoon()}
    else if(e.target.classList.contains("blk")){X.ans[X.ids[X.i]]=blankVals();saveExamSoon();markNav()}});
  $("studyBody").addEventListener("toggle",e=>{const d=e.target;if(d.open&&!d.dataset.t&&d.parentNode.classList.contains("xr")){d.dataset.t=1;typeset(d)}},true);
  $("studyBody").addEventListener("change",e=>{if(X&&X.done&&e.target.dataset.xp)setExamPts(e.target.dataset.xp,+e.target.value)});
  $("studyBody").addEventListener("click",e=>{if(X){examClick(e);return}if(HV){histClick(e);return}if(!S)return;const b=e.target.closest("button");if(!b)return;
    if(b.id==="sExit"){closeStudy();return}
    if(b.dataset.report){openReport(b.dataset.report);return}
    if(b.dataset.opt&&!S.answered){checkAbcd(b.dataset.opt);return}
    if(b.closest("[data-pf]")&&!S.answered){const g=b.closest("[data-pf]");g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));return}
    if(b.id==="sCheck"&&!S.answered){S.list[S.i].type==="pf"?checkPf():checkOpen(false);return}
    if(b.id==="sSkip"&&!S.answered){checkOpen(true);return}
    if(b.dataset.ins!==undefined){const f=curField();if(f)insertMath(+b.dataset.ins,f);return}
    if(b.dataset.self!==undefined&&!S.answered){selfCheck(b.dataset.self==="1");return}
    if(b.id==="sOverride"){const r=S.res[S.res.length-1];r.ok=true;recordResult(r.t.id,true,true);S.fin.ov=true;overrideUI();return}
    if(b.id==="sAi"){aiStudy(b);return}
    if(b.id==="sNext"){S.i++;renderStudy();return}
    if(b.id==="sSim"){S.list=[...S.list.slice(0,S.i+1),...S.sim,...S.list.slice(S.i+1)];S.i++;renderStudy();return}
    if(b.id==="sAgain"){startStudy(shuffled(S.res.filter(r=>!r.ok).map(r=>r.t)));return}
    if(b.id==="sMark"){markDone(S.res.filter(r=>r.ok).map(r=>r.t.id));b.textContent="Zapisano jako zrobione";b.disabled=true;updateProgress()}});
  /* zmiana karty w czasie arkusza: zapamiętujemy chwilę wyjścia (X.away), po powrocie pytamy, czy czas miał lecieć */
  document.addEventListener("visibilitychange",()=>{if(!X||X.done||$("study").hidden)return;
    clearInterval(xTimer);xTimer=null;
    if(document.hidden){if(!X.nt&&!X.paused&&!X.away)X.away=Date.now();if(X.away||saveT)saveExam();return}
    if(X.away){if(Date.now()-X.away<AWAY_MIN){delete X.away;saveExam()}else renderExam()}
    tickExam();runTimer()});
  addEventListener("pagehide",()=>{if(X&&saveT)saveExam()});   // zamknięcie strony – dopisz odłożony zapis
  $("studyBody").addEventListener("keydown",e=>{if(e.key!=="Enter")return;
    if(e.target.id==="sIn"&&S&&!S.answered){e.preventDefault();checkOpen(false);return}
    if(e.target.classList.contains("blk")&&e.target.tagName!=="SELECT"){e.preventDefault();const ins=[...document.querySelectorAll("#studyBody .blk")],n=ins[ins.indexOf(e.target)+1];   // Enter: następna luka, w ostatniej – Sprawdź
      if(n)n.focus();else if(S&&!S.answered)checkOpen(false);else e.target.blur()}});
  $("studyBody").addEventListener("focusin",e=>{if(e.target.matches(MATH_FIELDS))lastBlk=e.target});
  /* przycisk matematyczny nie zabiera fokusu z pola – na telefonie klawiatura nie chowa się przy każdym stuknięciu */
  $("studyBody").addEventListener("pointerdown",e=>{if(e.target.closest("[data-ins],[data-xins]")&&document.activeElement&&document.activeElement.matches(MATH_FIELDS))e.preventDefault()})}

/* =====================================================================
   7b. ARKUSZ NA CZAS (cały arkusz po kolei, licznik 3 h, wynik w punktach)
      - stan zapisywany w localStorage (EXAM_KEY): można przerwać i wznowić,
        czas liczy się od startu (jak na egzaminie, także gdy strona jest zamknięta),
        przycisk „Pauza” zatrzymuje licznik (X.paused = chwila zatrzymania; po wznowieniu
        start przesuwa się o długość pauzy, a X.pz sumuje pauzy do podsumowania); w czasie pauzy zadania są ukryte,
      - po powrocie na kartę (X.away = chwila wyjścia) pytanie: czas leciał czy przywrócić czas sprzed wyjścia
        (do odpowiedzi licznik stoi; nieobecność krótsza niż AWAY_MIN liczy się normalnie),
      - zamknięte i P/F oceniane automatycznie, otwarte: porównanie wyniku
        (z przyciskiem „inny zapis – zaliczam” i ręcznym wyborem punktów), dowody: samoocena.
   ===================================================================== */
let X=null,xTimer=null;
/* LOSOWY ARKUSZ PRÓBNY – układ bierze z losowego prawdziwego arkusza formuły 2023 za 50 pkt: każde miejsce dostaje zadanie
   tego samego typu, za tyle samo punktów i z tego samego działu, w miarę możliwości też z tego samego tematu i o tej samej trudności,
   ale z innych matur. Zadania z podpunktami (np. 12.1 i 12.2) wchodzą w całości, jeśli jest pasująca para z innej matury.
   Pomijane: zadania spoza podstawy 2023, niemal identyczne (t.same) i drugi podpunkt już użytego zadania; rzadziej – zadania już robione.
   W zapisie arkusza k = „poziom|losowy”, a resztę (numery) odtwarza sheetOf z samej listy ids – także z historii i synchronizacji. */
const RAND_NAME="Losowy arkusz",randKey=lv=>lv+"|losowy",isRand=x=>/^(podstawowy|rozszerzony)\|losowy$/.test(x.k),randMem=new WeakMap();
const isF23=sh=>!/formuła 2015|stara matura/.test(sh.sheet),sheetPts=sh=>[...sh.items.keys()].reduce((a,id)=>a+byId[id].points,0);
function sheetOf(x){if(isMan(x))return manSheet(x);if(!isRand(x))return SHEETS[x.k];
  const key=x.ids.join(),m=randMem.get(x);if(m&&m.key===key)return m.sh;
  const ids=x.ids.filter(id=>byId[id]),items=new Map(),level=x.k.split("|")[0];let n=0;
  for(let i=0;i<ids.length;){let j=i+1;while(j<ids.length&&sib(byId[ids[j]])===sib(byId[ids[i]]))j++;n++;
    for(let q=i;q<j;q++)items.set(ids[q],{sheet:RAND_NAME,number:j-i>1?n+"."+(q-i+1):String(n),page:0,numKey:n*100+(j-i>1?q-i+1:0)});i=j}
  const sh={k:x.k,level,sheet:RAND_NAME,key:0,items};randMem.set(x,{key,sh});return sh}
/* Na maturze CKE (podstawowa, 50 pkt) jest ok. 25 zadań zamkniętych za 25 pkt i ok. 10 otwartych za 25 pkt, przemieszanych: pierwsze otwarte
   jest zwykle 3.–7. w arkuszu, a zamkniętych z rzędu bywa 4–11. Wzorem nie są więc arkusze z dłuższą serią (próbny z grudnia 2026: wszystkie
   25 zamkniętych na początku; sierpień 2025: 15 z rzędu) – losowy arkusz wyglądałby wtedy, jakby miał same zamknięte. */
const RAND_RUN=12;
function closedRun(sh){let m=0,n=0;[...sh.items].sort((a,b)=>a[1].numKey-b[1].numKey).forEach(([id])=>{n=isClosed(byId[id])?n+1:0;m=Math.max(m,n)});return m}
function randomSheet(level){
  const all=SHEET_LIST.filter(s=>s.level===level&&isF23(s)&&sheetPts(s)===50),mix=all.filter(s=>closedRun(s)<=RAND_RUN),tpls=mix.length?mix:all,tpl=tpls[Math.floor(Math.random()*tpls.length)];
  const groups=l=>{const g=new Map();l.forEach(t=>{const k=sib(t);g.has(k)?g.get(k).push(t):g.set(k,[t])});return[...g.values()]};
  const pool=TASKS.filter(t=>t.level===level&&!t.ai&&!(t.core&&t.core.s==="poza")),multi=groups(TASKS.filter(t=>t.level===level)).filter(g=>g.length>1&&g.every(t=>pool.includes(t))).map(g=>g.slice().sort((a,b)=>a.numKey-b.numKey));
  // miejsca w arkuszu: podpunkty jednego zadania razem
  const base=new Map();[...tpl.items.entries()].sort((a,b)=>a[1].numKey-b[1].numKey).forEach(([id,it])=>{const k=it.number.split(".")[0];base.has(k)?base.get(k).push(byId[id]):base.set(k,[byId[id]])});
  const out=[...base.values()].map(slot=>({slot,got:null})),used=new Set(),sheets={},sk={};
  const free=t=>!used.has(t.id)&&!used.has(sib(t))&&!(t.same||[]).some(id=>used.has(id));
  const score=(t,s)=>(t.topic===s.topic?3:0)+(t.difficulty===s.difficulty?1.5:0)+(t.formulas.includes("2023")?.5:0)-(results[t.id]||isDone(t.id)?1.5:0)
    -(t.sheet===tpl.sheet?2:0)-1.2*(sheets[t.sheet]||0)-.7*Math.max(0,...(t.skills||[]).map(x=>sk[x]||0))+2*Math.random();
  const best=(l,f)=>{let b=null,v=-Infinity;l.forEach(x=>{const s=f(x);if(s>v){v=s;b=x}});return b};
  const take=g=>{g.forEach(t=>{used.add(t.id);used.add(sib(t));(t.skills||[]).forEach(x=>{sk[x]=(sk[x]||0)+1})});sheets[g[0].sheet]=(sheets[g[0].sheet]||0)+1;return g};
  const fits=(t,s)=>t.type===s.type&&t.points===s.points,same=(t,s)=>fits(t,s)&&t.section===s.section;
  out.filter(o=>o.slot.length>1).forEach(o=>{const c=multi.filter(g=>g.length===o.slot.length&&g.every((t,i)=>same(t,o.slot[i])&&free(t)));
    if(c.length)o.got=take(best(c,g=>g.reduce((a,t,i)=>a+score(t,o.slot[i]),0)/g.length))});
  // najpierw miejsca, do których pasuje najmniej zadań
  const rest=[];out.forEach(o=>{if(!o.got){o.got=[];o.slot.forEach((s,i)=>rest.push({o,s,i,n:pool.filter(t=>same(t,s)).length}))}});
  rest.sort((a,b)=>a.n-b.n).forEach(r=>{let c=pool.filter(t=>same(t,r.s)&&free(t));if(!c.length)c=pool.filter(t=>fits(t,r.s)&&free(t));
    r.o.got[r.i]=c.length?take([best(c,t=>score(t,r.s))])[0]:r.s});
  return out.flatMap(o=>o.got.map(t=>t.id))}
/* TRUDNOŚĆ ARKUSZA 0–100 (50 = przeciętny arkusz formuły 2023 na tym poziomie; osobna skala dla podstawy i rozszerzenia).
   t.lz – oczekiwany % punktów za zadanie (licz_trudnosc.py). Różnica 50 punktów skali = 1 logit średniego wyniku, a wynik
   ucznia przelicza się o tyle samo logitów, więc 0% i 100% zostają bez zmian. */
const DIFF_K=50,logit=p=>Math.log(p/(1-p));let diffRef=null;
function sheetLz(sh){let p=0,m=0;sh.items.forEach((_,id)=>{const t=byId[id];if(t&&t.lz){p+=t.lz*t.points;m+=t.points}});return m?p/m/100:0}
function sheetDiff(sh){const e=sheetLz(sh);if(!e)return null;
  if(!diffRef){diffRef={};["podstawowy","rozszerzony"].forEach(lv=>{const l=SHEET_LIST.filter(s=>s.level===lv&&isF23(s)&&![...s.items.keys()].some(id=>byId[id].pryw)).map(sheetLz).filter(Boolean);
    diffRef[lv]=l.reduce((a,x)=>a+logit(x),0)/l.length})}
  return Math.max(0,Math.min(100,Math.round(50+DIFF_K*(diffRef[sh.level]-logit(e)))))}
/* wynik (ułamek 0–1) w przeliczeniu na arkusz o trudności 50, w % */
const adjPct=(p,d)=>p<=0?0:p>=1?100:Math.round(100/(1+Math.exp(-logit(p)-(d-50)/DIFF_K)));
function diffHTML(sh){const d=sheetDiff(sh);if(d===null)return"";
  return'<details class="trd"><summary>Trudność arkusza: '+(isRand(X)?"szacunkowo ":"")+d+'/100</summary><p><b>50</b> to przeciętny arkusz formuły 2023 na poziomie '+(sh.level==="podstawowy"?"podstawowym":"rozszerzonym")+'. Więcej oznacza trudniejszy, mniej – łatwiejszy. Arkusze z formuły 2015 są na tej samej skali.</p>'
    +'<p><b>Jak ją liczymy:</b> z tego, jaki procent punktów zdający zdobywają za poszczególne zadania. Dla matur w terminie głównym z lat 2020–2026 są to dane CKE, z poprawką na różnice między rocznikami. Dla pozostałych arkuszy to szacunek na podstawie podobnych zadań.</p>'
    +'<p><b>Co daje:</b> po zakończeniu zobaczysz też wynik przeliczony na arkusz o trudności 50, więc łatwiej porównasz różne arkusze. To nie jest ocena CKE i nie zmienia punktów ani progu zdania.</p>'
    +'<p><b>Błąd pomiaru:</b> zwykle ok. ±10 punktów trudności, czasem do ±15. W przeliczonym wyniku to ok. ±5 punktów procentowych (czasem do ±7), a przy wynikach bliskich 0% lub 100% mniej. Arkusze, które różnią się o mniej niż 10 punktów, mogą być w rzeczywistości równie trudne. Najmniej pewne jest porównanie formuły 2015 z 2023.</p></details>'}
const adjText=(sh,p,m)=>{const d=sheetDiff(sh);return d===null||!m?"":"Po uwzględnieniu trudności arkusza ("+d+"/100): ok. "+adjPct(p/m,d)+"%"};
let saveT=0;
function saveExamSoon(){clearTimeout(saveT);saveT=setTimeout(saveExam,600)}   // pisanie w polu: zapis po chwili przerwy
function saveExam(){clearTimeout(saveT);saveT=0;if(!X){store.del(EXAM_KEY);return}if(!X.hist)store.set(EXAM_KEY,JSON.stringify(X));if(X.done&&X.hid)histPut(X)}   // ukończony arkusz trafia też do historii
function loadExam(){try{const x=JSON.parse(store.get(EXAM_KEY)||"null");if(x&&Array.isArray(x.ids)){x.ids=x.ids.filter(id=>byId[id]);if(!sheetOf(x))return null;x.ids=x.ids.filter(id=>sheetOf(x).items.has(id));x.i=Math.min(x.i||0,x.ids.length-1);return x.ids.length?x:null}}catch(e){}return null}
function stopExam(){if(saveT&&X)saveExam();clearInterval(xTimer);xTimer=null;X=null}
const AWAY_MIN = 3000;                         // ms: krótsze wyjście z karty nie wywołuje pytania
const examLeft=(x=X)=>x.nt?Infinity:x.start+x.dur-(x.paused||x.away||Date.now());   // przy pauzie i do odpowiedzi po powrocie na kartę czas stoi
function unpauseExam(){if(!X.paused)return;const d=Math.max(0,Date.now()-X.paused);X.start+=d;X.pz=(X.pz||0)+d;delete X.paused}
function togglePause(){if(X.paused)unpauseExam();else X.paused=Date.now();saveExam();renderExam();runTimer()}
function awayAnswer(restore){const d=Math.max(0,Date.now()-X.away);delete X.away;if(restore){X.start+=d;X.pz=(X.pz||0)+d}saveExam();
  if(examLeft()<=0){finishExam(true);return}renderExam();runTimer()}
function fmtTime(ms){const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/3600)+":"+String(Math.floor(s/60)%60).padStart(2,"0")+":"+String(s%60).padStart(2,"0")}
const xItem=id=>sheetOf(X).items.get(id);
/* przycisk wznowienia arkusza (albo jego wyniku) pod „Ucz się” i „Rozwiąż arkusz” */
function updExamBtn(){const x=loadExam(),r=$("goRes");r.hidden=!x;
  if(x)r.textContent=x.done?"Wynik arkusza: "+sheetOf(x).sheet:"Wznów: "+sheetOf(x).sheet+" ("+(x.nt?"bez limitu czasu":SET.clock?"zostało "+fmtTime(examLeft(x))+(x.paused?", pauza":""):x.paused?"pauza":"w trakcie")+")"}
/* nowy arkusz; gdy inny jest rozpoczęty, najpierw pytanie. Zwraca false po rezygnacji */
function askExam(k,rand,nt){const old=loadExam();
  if(old&&!old.done&&!confirm("Masz rozpoczęty arkusz „"+sheetOf(old).sheet+"”. Zacząć nowy? Poprzednie odpowiedzi przepadną."))return false;
  if(rand)startExam(randKey(k),randomSheet(k),nt);else startExam(k,null,nt);return true}
function startExam(k,list,nt){const ids=list||[...SHEETS[k].items.entries()].sort((a,b)=>a[1].numKey-b[1].numKey).map(e=>e[0]);
  X={k,ids,ans:{},start:Date.now(),dur:nt?0:SET.min*60000,i:0,done:false,pts:{},auto:{},...(nt?{nt:true}:{})};   // nt – bez limitu czasu: bez zegara, pauzy i pytania po powrocie na kartę
  saveExam();openExam()}
function openExam(){loadSolutions();S=null;HV=false;$("study").hidden=false;document.body.style.overflow="hidden";clearInterval(xTimer);
  if(!X.done&&examLeft()<=0){finishExam(true);return}
  if(X.done){renderExamResult();return}
  renderExam();runTimer()}
/* licznik co sekundę tylko, gdy czas płynie i karta jest widoczna (pauza, pytanie po powrocie, ukryta karta – bez timera) */
function runTimer(){clearInterval(xTimer);xTimer=null;if(X&&!X.done&&!X.nt&&!X.paused&&!X.away&&!document.hidden)xTimer=setInterval(tickExam,1000)}
const CLOCK_LAST=15*60000;                      // ms: przy ukrytym zegarze pokazuje się on na ostatnie 15 minut
const clockOff=()=>!SET.clock&&examLeft()>=CLOCK_LAST;
function tickExam(){if(!X||X.done||X.nt){clearInterval(xTimer);xTimer=null;return}const l=examLeft(),el=$("xT");
  if(el){const v=fmtTime(l);if(el.textContent!==v)el.textContent=v;el.classList.toggle("low",l<CLOCK_LAST&&!X.paused&&!X.away);el.hidden=clockOff()}if(l<=0)finishExam(true)}
const xAnswered=id=>{const a=X.ans[id];return Array.isArray(a)?a.length>0&&a.every(Boolean):!!(a&&String(a).trim())};
function markNav(){const b=document.querySelector('.xnav [data-xj="'+X.i+'"]');if(b)b.classList.toggle("an",xAnswered(X.ids[X.i]))}
function renderExam(){const sh=sheetOf(X),t=byId[X.ids[X.i]],a=X.ans[t.id],it=xItem(t.id),pf=pfParts(t),bl=blankParts(t),av=Array.isArray(a)?a:!a?[]:bl&&bl.letters?String(a).split(/[\s,;]+/):[a];
  let h='<div class="shd xhd"><b>'+esc(sh.sheet)+" · "+esc(sh.level)+'</b>'+(X.nt?"":'<span class="xt" id="xT" title="pozostały czas"'+(clockOff()?" hidden":"")+'>'+fmtTime(examLeft())+'</span>')+(X.away||X.nt?"":'<button id="xPause" aria-label="'+(X.paused?"Wznów czas":"Pauza")+'" aria-pressed="'+!!X.paused+'" title="'+(X.paused?"Wznów odliczanie czasu":"Zatrzymaj odliczanie czasu – zadania zostaną ukryte")+'">'+(X.paused?"▶ Wznów czas":'⏸<span class="xl"> Pauza</span>')+"</button>")+'<span class="esp"></span><button id="xExit" title="Odpowiedzi i czas są zapisane – możesz wrócić przyciskiem „Wznów”">Przerwij</button>'+(X.away?"":'<button class="pri" id="xEnd">Zakończ<span class="xl"> i sprawdź</span></button>')+"</div>";
  if(X.away){const d=Date.now()-X.away,run=X.start+X.dur-Date.now();
    h+='<div class="card xpz"><p><b>Karta z arkuszem była nieaktywna przez '+fmtTime(d)+'.</b></p><p class="xmeta">Czy w tym czasie zegar miał odliczać czas? Do wyboru licznik stoi, a zadania są ukryte.</p>'
     +'<div class="btns"><button class="pri" id="xAwayBack">Przywróć czas sprzed wyjścia<small>zostanie '+fmtTime(examLeft())+'</small></button><button id="xAwayRun">Czas leciał<small>'+(run>0?"zostanie "+fmtTime(run):"czas minął – arkusz się zakończy")+"</small></button></div></div>";
    setHTML($("studyBody"),h);$("study").scrollTop=0;return}
  if(X.paused){h+='<div class="card xpz"><p><b>Czas zatrzymany.</b></p><p class="xmeta">Zadania są ukryte na czas pauzy. Odpowiedzi są zapisane.</p><div class="btns"><button class="pri" id="xPause2">▶ Wznów czas</button></div></div>';
    setHTML($("studyBody"),h);$("study").scrollTop=0;return}
  h+='<div class="xnav" aria-label="Spis zadań">'+X.ids.map((id,j)=>'<button data-xj="'+j+'" class="'+(xAnswered(id)?"an":"")+'"'+(j===X.i?' aria-current="true"':"")+">"+esc(xItem(id).number)+"</button>").join("")+"</div>";
  h+='<div class="card"><div class="ch"><div><span class="nr">Zadanie '+esc(it.number)+'</span><span class="src">'+t.points+" pkt · "+X.ids.length+" zadań w arkuszu</span></div></div>"+(X.i?"":diffHTML(sh))
   +'<div class="d">'+(pf?questionHTML(t,"data-xpf"):rich(t.question,bl&&!bl.below?k=>blankHTML(bl,k,av[k]):null)+(t.type==="abcd"?"":optionsHTML(t)))+"</div>";
  if(t.type==="abcd")h+=["A","B","C","D"].map(k=>'<button class="optb'+(a===k?" sel":"")+'" data-xo="'+k+'"><b>'+k+".</b><span>"+(t.options?esc(t.options[k]):"(zobacz rysunek w treści)")+"</span></button>").join("");
  else if(t.type==="pf"&&!pf)h+=t.answer.split(",").map((_,k)=>'<div class="pfr" data-xpf="'+k+'"><span>Stwierdzenie '+(k+1)+':</span><button data-v="P" aria-pressed="false">P</button><button data-v="F" aria-pressed="false">F</button></div>').join("");
  else if(t.type==="open"&&bl)h+=blankHint(bl,av)+(bl.letters?"":pvBox(true)+'<div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-xins="'+i+'">'+esc(b[0])+"</button>").join("")+"</div>");
  else if(t.type==="open")h+='<input type="text" class="sinp" id="xIn" placeholder="Wpisz wynik, np. 3/4 lub x=2 lub x=-1 albo (-2,5)" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" value="'+esc(a||"")+'">'+pvBox()+'<div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-xins="'+i+'">'+esc(b[0])+"</button>").join("")+"</div>"
    +aiField('<textarea class="sinp swk" id="xWork" rows="4" placeholder="'+aiHint("")+'" autocapitalize="off" spellcheck="false">'+esc((X.work&&X.work[t.id])||"")+"</textarea>")+aiPrivHTML(true);
  else if(t.type==="proof")h+=aiField('<textarea class="sinp" id="xIn" rows="6" placeholder="Wpisz dowód (lub to, do czego udało się dojść). Po zakończeniu arkusza oceni go AI – punkty możesz też ustawić sam.">'+esc(a||"")+'</textarea>')+'<div class="mb">'+MATH_BUTTONS.map((b,i)=>'<button data-xins="'+i+'">'+esc(b[0])+"</button>").join("")+"</div>"+aiPrivHTML(true);
  h+='<div class="btns"><button id="xPrev"'+(X.i?"":" disabled")+'>← Poprzednie</button><button class="pri" id="xNext">'+(X.i+1<X.ids.length?"Następne →":'Zakończ<span class="xl"> i sprawdź</span>')+"</button></div></div>";
  setHTML($("studyBody"),h);
  if(t.type==="pf"&&Array.isArray(a))document.querySelectorAll("[data-xpf]").forEach((r,k)=>r.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.v===a[k])));
  typeset($("studyBody"));$("study").scrollTop=0;showPreview(document.querySelector("input#xIn"),true);
  const cur=document.querySelector('.xnav [aria-current="true"]');if(cur){const nv=cur.parentNode;nv.scrollLeft=cur.offsetLeft-nv.clientWidth/2+cur.offsetWidth/2}}
function confirmEnd(b){const n=X.ids.filter(id=>!xAnswered(id)&&byId[id].type!=="proof").length;
  if(!b.dataset.arm){const old=b.innerHTML;b.dataset.arm=1;b.textContent=n?"Na pewno? Bez odpowiedzi: "+n:"Na pewno zakończyć?";b.classList.add("dng");setTimeout(()=>{if(b.isConnected){delete b.dataset.arm;b.innerHTML=old;b.classList.remove("dng")}},4000);return}
  finishExam(false)}
function examClick(e){const b=e.target.closest("button");if(!b)return;
  if(X.done){resultClick(b);return}
  if(b.id==="xAwayBack"||b.id==="xAwayRun"){if(X.away)awayAnswer(b.id==="xAwayBack");return}
  if(X.away&&b.id!=="xExit")return;
  if(b.id==="xPause"||b.id==="xPause2"){togglePause();return}
  if(X.paused&&b.id!=="xEnd"&&b.id!=="xExit")return;
  const t=byId[X.ids[X.i]];
  if(b.dataset.xo){X.ans[t.id]=b.dataset.xo;saveExam();document.querySelectorAll("[data-xo]").forEach(x=>x.classList.toggle("sel",x===b));markNav();return}
  const pr=b.closest("[data-xpf]");if(pr&&b.dataset.v){pr.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));
    X.ans[t.id]=[...document.querySelectorAll("[data-xpf]")].map(r=>{const q=r.querySelector('[aria-pressed="true"]');return q?q.dataset.v:""});saveExam();markNav();return}
  if(b.dataset.xins!==undefined){const f=curField();if(!f)return;insertMath(+b.dataset.xins,f);
    if(f.id==="xWork")(X.work||(X.work={}))[t.id]=f.value;else X.ans[t.id]=blankParts(t)?blankVals():$("xIn").value;
    saveExam();markNav();return}
  if(b.dataset.xj!==undefined){X.i=+b.dataset.xj;saveExam();renderExam();return}
  if(b.id==="xPrev"){X.i--;saveExam();renderExam();return}
  if(b.id==="xNext"){if(X.i+1<X.ids.length){X.i++;saveExam();renderExam()}else confirmEnd(b);return}
  if(b.id==="xEnd"){confirmEnd(b);return}
  if(b.id==="xExit"){stopExam();$("study").hidden=true;document.body.style.overflow="";updExamBtn()}}
function finishExam(timeUp){clearInterval(xTimer);unpauseExam();delete X.away;if(!X.hid)X.hid=Date.now();X.done=true;X.end=X.nt?Date.now():Math.min(Date.now(),X.start+X.dur);X.timeUp=!!timeUp;X.pts={};X.auto={};const rec=[];   // wyniki zapisywane raz na koniec, a nie po każdym zadaniu
  X.ids.forEach(id=>{const t=byId[id],a=X.ans[id],bl=blankParts(t);let ok=null,part=0;
    if(t.type==="open"&&bl&&Array.isArray(a)){const g=blankScore(t,a);part=g.filter(Boolean).length/g.length;ok=part===1}   // luki: punkty za każdą dobrą
    else if(t.type==="abcd")ok=a===t.answer.trim();
    else if(t.type==="pf"){const w=t.answer.split(",").map(v=>v.trim());ok=Array.isArray(a)&&w.every((v,k)=>a[k]===v)}
    else if(t.type==="open")ok=!!(a&&checkAnswer(a,t.answer));
    X.auto[id]=ok;X.pts[id]=ok?t.points:Math.floor(t.points*part+1e-9);
    if(ok!==null&&(ok||xAnswered(id)||SET.empty&&t.type!=="proof")){putResult(id,ok);rec.push("r:"+id)}});
  saveResults();syncMark(...rec);if(SET.doneX)markDone(X.ids.filter(id=>X.auto[id]));dayAdd(X.ids.filter(xAnswered));
  saveExam();$("study").hidden=false;document.body.style.overflow="hidden";renderExamResult();if(aiExamItems().length)aiCheck();aiExam()}
function examTotals(){let p=0,m=0;X.ids.forEach(id=>{p+=X.pts[id]||0;m+=byId[id].points});return[p,m]}
function setExamPts(id,v){const t=byId[id];X.pts[id]=v;saveExam();recordResult(id,v>=t.points,X.auto[id]!==null,true);showScore();showCard(id)}
/* Wynik u góry. Dopóki AI ocenia zadania, zamiast sumy (byłaby zaniżona i zaraz by się zmieniła) jest kółko i punkty już pewne. */
function scoreHTML(){const sh=sheetOf(X),[p,m]=examTotals();
  if(aiWaits(X)){let a=0,b=0;X.ids.forEach(id=>{if(!aiWaits(X,id)){a+=X.pts[id]||0;b+=byId[id].points}});const n=aiRun.ids.length;
    return'<div class="sum">'+aiSpin("Liczymy punkty…")+'</div><p class="xmeta">AI ocenia jeszcze '+n+" "+plural(n)+". Zwykle trwa to kilkanaście sekund."+(b?" Pozostałe zadania: <b>"+a+" / "+b+" pkt</b>.":"")+"</p>"}
  const pc=Math.round(100*p/m);
  return'<div class="sum">Wynik: <span id="xTot">'+p+" / "+m+" pkt ("+pc+'%)</span> <span id="xPass">'+passHTML(sh.level,pc)+'</span></div><p class="xmeta" id="xAdj">'+adjText(sh,p,m)+"</p>"}
function showScore(){const s=$("xScore");if(!s||!X||!X.done)return;s.innerHTML=scoreHTML();$("xAiSt").innerHTML=aiExamStatus();$("xRev").disabled=aiWaits(X)}
const cardClass=id=>aiWaits(X,id)?"wait":(X.pts[id]||0)>=byId[id].points?"ok":"bad";
/* arkusz: przybliżenie nie dostaje punktów samo – decyduje AI albo uczeń */
const examNear=id=>!(X.ai&&X.ai[id])&&X.auto[id]===false&&(X.pts[id]||0)<byId[id].points&&isNear(byId[id],X.ans[id]);
function cardMark(id){const pt=X.pts[id]||0;return aiWaits(X,id)?"AI ocenia…":examNear(id)?"przybliżenie":pt>=byId[id].points?"dobrze":pt>0?"częściowo":X.auto[id]===null&&!(X.ai&&X.ai[id])?"do samooceny":"źle"}
function showCard(id){const c=document.querySelector('.xr[data-xr="'+CSS.escape(id)+'"]');if(!c)return;
  c.classList.remove("ok","bad","wait");c.classList.add(cardClass(id));c.querySelector(".src").textContent=cardMark(id);
  const s=c.querySelector("select[data-xp]");s.value=String(X.pts[id]||0);s.disabled=aiWaits(X,id)}
function yourAnswerHTML(t,a){
  if(t.type==="proof")return a&&String(a).trim()?esc(a):'<span class="muted">dowód – oceń sam, porównując z rozwiązaniem</span>';
  if(a==null||(Array.isArray(a)?!a.some(Boolean):!String(a).trim()))return'<span class="muted">brak odpowiedzi</span>';
  if(t.type==="abcd")return"<b>"+esc(a)+".</b> "+(t.options&&t.options[a]?esc(t.options[a]):"");
  if(t.type==="pf")return partLines(a.map(v=>PF_NAME[v]||"—"));
  if(Array.isArray(a))return partsHTML(blankParts(t),a.map(v=>String(v||"").trim()?esc(v):'<span class="muted">—</span>'));
  return esc(a)}
function renderExamResult(){const sh=sheetOf(X),used=(X.end||Date.now())-X.start;
  let h='<div class="shd"><b>Wynik arkusza · '+esc(sh.sheet)+" · "+esc(sh.level)+'</b><button id="xClose">'+(X.hist?"← Historia":"Zamknij")+"</button></div>"
   +'<div id="xScore" role="status">'+scoreHTML()+'</div><div id="xAiSt" aria-live="polite">'+aiExamStatus()+"</div>"
   +'<p class="xmeta">Data: '+esc(fmtDate(X.end||X.hid||Date.now()))+'. Czas: '+(X.nt?"bez limitu":fmtTime(used))+(X.pz?" (bez pauz; zatrzymany łącznie "+fmtTime(X.pz)+")":"")+(X.timeUp?" – czas minął, arkusz zakończono automatycznie":"")+". Zamknięte i P/F są ocenione automatycznie. Przy zadaniach otwartych i dowodach sprawdź rozwiązanie i w razie potrzeby zmień liczbę punktów (np. za częściowe rozwiązanie).</p>"
   +'<div class="btns" style="margin:0 0 14px"><button class="pri" id="xRev"'+(aiWaits(X)?" disabled":"")+">Powtórz błędne w trybie nauki</button></div>";
  X.ids.forEach(id=>{const t=byId[id],a=X.ans[id],pt=X.pts[id]||0,au=X.auto[id];
    const sel='<select data-xp="'+esc(id)+'" aria-label="Punkty za zadanie"'+(aiWaits(X,id)?" disabled":"")+">"+Array.from({length:t.points+1},(_,k)=>'<option value="'+k+'"'+(k===pt?" selected":"")+">"+k+"</option>").join("")+"</select> / "+t.points+" pkt";
    h+='<div class="card xr '+cardClass(id)+'" data-xr="'+esc(id)+'"><div class="ch"><div><span class="nr">Zadanie '+esc(xItem(id).number)+'</span><span class="src">'+cardMark(id)+"</span>"+(isRand(X)?'<div class="src als">z arkusza: '+esc(byId[id].sheet)+", zad. "+esc(byId[id].number)+"</div>":"")+'</div><label class="xpts">'+sel+"</label></div>"
     +'<div class="xa"><b>Twoja odpowiedź:</b> '+yourAnswerHTML(t,a)+"</div>"
     +(X.work&&X.work[id]&&String(X.work[id]).trim()?'<div class="xa"><b>Twoje rozwiązanie:</b><div class="awk">'+esc(X.work[id])+"</div></div>":"")
     +'<div class="aiw" data-ai="'+esc(id)+'">'+(X.ai&&X.ai[id]?aiHTML(X.ai[id],t.points):"")+"</div>"
     +(t.type==="proof"?"":'<div class="xa"><b>Poprawna:</b> '+answerHTML(t)+"</div>")
     +(examNear(id)?'<div class="xa nrt"><b>Prawie!</b> Dobra wartość, ale to przybliżenie. '+NEAR_TXT+" Liczbę punktów możesz zmienić u góry tej karty.</div>":"")
     +(t.type==="open"&&!(blankParts(t)||{}).letters&&au===false&&a&&String(a).trim()&&pt<t.points?'<div class="ovr"><button data-xsame="'+esc(id)+'">To samo, tylko inny zapis – zaliczam</button></div>':"")
     +'<details><summary>Treść i rozwiązanie</summary><div class="d">'+questionHTML(t,"data-none")+'</div><div class="ans">'+solutionHTML(t)+"</div></details></div>"});
  setHTML($("studyBody"),h);$("study").scrollTop=0;typesetResult()}
/* wynik arkusza (ok. 35 kart): wzory składane w kartach blisko ekranu, a treść i rozwiązanie dopiero po otwarciu */
let resIO=null;
function typesetResult(){const cards=[...document.querySelectorAll("#studyBody .xr")],parts=c=>[...c.children].filter(x=>x.tagName!=="DETAILS");
  if(resIO)resIO.disconnect();
  if(!("IntersectionObserver" in window)){typeset(cards.flatMap(parts));return}
  resIO=new IntersectionObserver(es=>{const b=es.filter(e=>e.isIntersecting).map(e=>e.target);b.forEach(c=>resIO.unobserve(c));if(b.length)typeset(b.flatMap(parts))},{root:$("study"),rootMargin:"600px 0px"});
  cards.forEach(c=>resIO.observe(c))}
function resultClick(b){
  if(b.id==="xAiGo"){aiExam(true);return}
  if(b.dataset.xsame){const id=b.dataset.xsame;if(aiWaits(X,id))return;setExamPts(id,byId[id].points);b.closest(".ovr").textContent="Zaliczone – inny zapis tego samego wyniku.";return}
  if(b.id==="xClose"){if(X.hist){renderHistory();return}store.del(EXAM_KEY);closeStudy();updExamBtn();return}
  if(b.id==="xRev"){const l=X.ids.filter(id=>(X.pts[id]||0)<byId[id].points).map(id=>byId[id]);if(!X.hist)store.del(EXAM_KEY);updExamBtn();if(l.length)startStudy(l);else{closeStudy()}}}

/* =====================================================================
   7c. HISTORIA ARKUSZY (ukończone arkusze na czas)
      - każdy ukończony arkusz to kopia stanu X z polem hid (chwila zakończenia) w HIST_KEY;
        zmiana punktów w wyniku (także otwartym z historii) aktualizuje wpis,
      - lista: data, arkusz, % i punkty, zdany / niezdany (podstawa: ≥ PASS_PCT %), rozszerzenie bez progu,
      - „Zobacz zadania” otwiera zwykły ekran wyniku (X.hist = true – nie rusza bieżącego arkusza),
      - trend % osobno dla poziomu podstawowego i rozszerzonego (wykres SVG, dymek przy punkcie).
   ===================================================================== */
let HV=false;                                  // ekran historii otwarty
let histMem=null;                              // historia w pamięci – localStorage czytany raz (przycisk odświeża się przy każdym filtrze)
function rawHist(){if(histMem)return histMem;try{const a=JSON.parse(store.get(HIST_KEY)||"[]");histMem=Array.isArray(a)?a.filter(e=>e&&e.hid):[]}catch(e){histMem=[]}return histMem}
function histWrite(a){histMem=a;store.set(HIST_KEY,JSON.stringify(a))}
function loadHist(){return rawHist().filter(e=>isMan(e)?manOk(e):Array.isArray(e.ids)&&e.ids.some(id=>byId[id])&&sheetOf(e))}
function histPut(x){const a=rawHist().slice(),c=JSON.parse(JSON.stringify(x));["hist","i","paused","away"].forEach(k=>delete c[k]);const i=a.findIndex(e=>e.hid===c.hid),bare=o=>JSON.stringify({...o,mt:undefined});
  if(i>=0&&bare(a[i])===bare(c))return;   // bez zmian (mt = chwila ostatniej zmiany, dla synchronizacji)
  c.mt=Date.now();if(i>=0)a[i]=c;else a.push(c);histWrite(a);syncMark("h:"+c.hid)}
function histDel(hid){histWrite(rawHist().filter(e=>e.hid!==hid));syncMark("h:"+hid)}
/* WYNIK DODANY RĘCZNIE (arkusz rozwiązany poza stroną): k = „poziom|reczny”, ids puste, ans.nazwa, pts.p / pts.m = punkty i maksimum, end = data
   (południe). Te pola przepuszcza też syncCleanExam w starszych wersjach strony, więc synchronizacja niczego nie gubi.
   Nazwa taka jak arkusz ze strony = znana trudność (wiersz także w tabeli z trudnością). */
const MAN_NAME=80,manKey=lv=>lv+"|reczny",isMan=x=>/^(podstawowy|rozszerzony)\|reczny$/.test(x.k);
const manOk=x=>!!x.ans&&typeof x.ans.nazwa==="string"&&!!x.ans.nazwa.trim()&&!!x.pts&&x.pts.m>0&&x.pts.p>=0&&x.pts.p<=x.pts.m;
const manNorm=s=>s.toLowerCase().replace(/\s+/g," ").trim(),manFind=(lv,name)=>SHEET_LIST.find(s=>s.level===lv&&manNorm(s.sheet)===manNorm(name));
function manSheet(x){const level=x.k.split("|")[0],sheet=String(x.ans&&x.ans.nazwa||"").slice(0,MAN_NAME),s=manFind(level,sheet);return{k:x.k,level,sheet:s?s.sheet:sheet,key:0,items:s?s.items:new Map()}}
const histCmp=(a,b)=>(a.end||a.hid)-(b.end||b.hid)||a.hid-b.hid;   // według daty arkusza, a nie chwili dopisania
const histDate=x=>isMan(x)?new Date(x.end).toLocaleDateString("pl-PL"):fmtDate(x.end||x.hid);
const dayISO=t=>{const d=new Date(t);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
/* formularz: nowy wynik albo poprawka wpisu x */
function openMan(x){const box=$("hmBox"),lv=x?x.k.split("|")[0]:go.level==="rozszerzony"?"rozszerzony":"podstawowy",today=dayISO(Date.now());
  box.innerHTML='<form class="card hmf" id="hmF" novalidate><b>'+(x?"Popraw wynik":"Dodaj wynik")+'</b>'
    +'<label>Poziom<select id="hmL"><option value="podstawowy">podstawowy</option><option value="rozszerzony">rozszerzony</option></select></label>'
    +'<label>Nazwa arkusza<input type="text" id="hmN" list="hmS" maxlength="'+MAN_NAME+'" autocomplete="off" placeholder="np. Maj 2025 (główny)"></label><datalist id="hmS"></datalist>'
    +'<div class="hmr"><label>Wynik<input type="number" id="hmP" inputmode="numeric" min="0" max="100" step="1"></label><label>Maksimum punktów<input type="number" id="hmM" inputmode="numeric" min="1" max="100" step="1" value="50"></label>'
    +'<label>Data<input type="date" id="hmD" min="2000-01-01" max="'+today+'" value="'+today+'"></label></div>'
    +'<p class="xmeta">Masz wynik w procentach? Wpisz maksimum 100. Jeśli wybierzesz arkusz z podpowiedzi, wynik trafi też do tabeli z trudnością.</p>'
    +'<p class="hme" id="hmE" role="alert"></p><div class="btns"><button type="submit" class="pri">Zapisz</button><button type="button" id="hmX">Anuluj</button></div></form>';
  const names=()=>{$("hmS").innerHTML=SHEET_LIST.filter(s=>s.level===$("hmL").value).map(s=>'<option value="'+esc(s.sheet)+'"></option>').join("")};
  let own=!!x;const max=()=>{const s=!own&&manFind($("hmL").value,$("hmN").value);if(s)$("hmM").value=sheetPts(s)};   // maksimum z arkusza, dopóki uczeń nie wpisze swojego
  $("hmL").value=lv;if(x){$("hmN").value=x.ans.nazwa;$("hmP").value=x.pts.p;$("hmM").value=x.pts.m;$("hmD").value=dayISO(x.end)}
  names();$("hmL").onchange=()=>{names();max()};$("hmN").oninput=max;$("hmM").oninput=()=>{own=true};
  $("hmF").onsubmit=e=>{e.preventDefault();saveMan(x)};$("hAdd").hidden=true;box.scrollIntoView({block:"nearest"});$("hmN").focus()}
function closeMan(){$("hmBox").textContent="";$("hAdd").hidden=false;$("hAdd").focus()}
function saveMan(x){const num=id=>/^\d{1,3}$/.test($(id).value.trim())?+$(id).value:NaN,name=$("hmN").value.replace(/\s+/g," ").trim(),p=num("hmP"),m=num("hmM"),d=$("hmD").value,end=new Date(d+"T12:00").getTime();
  const bad=(id,t)=>{$("hmE").textContent=t;$(id).focus()};
  if(!name)return bad("hmN","Wpisz nazwę arkusza.");
  if(!(m>=1&&m<=100))return bad("hmM","Maksimum to liczba całkowita od 1 do 100.");
  if(!(p>=0&&p<=m))return bad("hmP","Wynik to liczba całkowita od 0 do "+m+".");
  if(!/^\d{4}-\d\d-\d\d$/.test(d)||!end||d<"2000-01-01"||d>dayISO(Date.now()))return bad("hmD","Podaj datę, nie późniejszą niż dzisiejsza.");
  histPut({k:manKey($("hmL").value),ids:[],hid:x?x.hid:Date.now(),start:end,end,dur:0,done:true,timeUp:false,ans:{nazwa:name},pts:{p,m},auto:{}});renderHistory();updExamBtn()}
function examPct(x){if(isMan(x))return{p:x.pts.p,m:x.pts.m,pct:Math.round(100*x.pts.p/x.pts.m)};let p=0,m=0;x.ids.forEach(id=>{if(byId[id]){p+=(x.pts&&x.pts[id])||0;m+=byId[id].points}});return{p,m,pct:m?Math.round(100*p/m):0}}
function passHTML(level,pct){return level==="podstawowy"?(pct>=PASS_PCT?'<span class="hz ok">✓ zdany</span>':'<span class="hz bad">✗ niezdany</span>'):'<span class="hz">bez progu</span>'}
/* arkusz ukończony przed dodaniem historii (wynik jeszcze w EXAM_KEY) – dopisz go raz */
function initHist(){const x=loadExam();if(x&&x.done&&!x.hid){x.hid=x.end||Date.now();store.set(EXAM_KEY,JSON.stringify(x));histPut(x)}}
const dShort=d=>new Date(d).toLocaleDateString("pl-PL",{day:"2-digit",month:"2-digit"});
function renderHistory(){stopExam();S=null;HV=true;$("study").hidden=false;document.body.style.overflow="hidden";
  const a=loadHist().sort((x,y)=>histCmp(y,x));
  let h='<div class="shd"><b>Historia arkuszy</b><button id="hClose">Zamknij</button></div><button id="hAdd" class="hadd">+ Dodaj wynik</button><div id="hmBox"></div>';
  const gr=a.filter(x=>!aiWaits(x));   // arkusz w trakcie oceny AI: bez wykresu i tabeli, bo wynik jeszcze się zmieni
  if(!a.length)h+='<p class="xmeta">Nie ma jeszcze ukończonych arkuszy. Po zakończeniu arkusza na czas jego wynik zapisze się tutaj. Możesz też dodać wynik arkusza rozwiązanego poza stroną.</p>';
  else{["podstawowy","rozszerzony"].forEach(lv=>{const n=gr.filter(x=>sheetOf(x).level===lv).length;if(!n)return;
      h+='<div class="card htr"><div class="hth"><b>Trend · poziom '+lv+'</b><span class="xmeta">'+n+" "+(n===1?"arkusz":pl3(n,"arkusze","arkuszy"))+" · "+(lv==="podstawowy"?"próg zdania "+PASS_PCT+"%":"bez progu zdania")+'</span></div><div class="hch" data-lv="'+lv+'"></div></div>'});
    h+=histDiffHTML(gr);
    h+=a.map(x=>{const sh=sheetOf(x),r=examPct(x),man=isMan(x);
      return'<div class="card hrow"><div class="hrm"><b>'+esc(sh.sheet)+'</b><span class="xmeta">poziom '+esc(sh.level)+" · "+esc(histDate(x))+(man?" · dodany ręcznie":(x.nt?" · bez limitu czasu":" · czas "+fmtTime((x.end||x.hid)-x.start))+(x.timeUp?" (czas minął)":""))+'</span></div>'
        +'<div class="hrr">'+(aiWaits(x)?aiSpin("AI ocenia zadania…"):'<span class="hpct">'+r.pct+'%</span><span class="xmeta">'+r.p+" / "+r.m+" pkt</span>"+passHTML(sh.level,r.pct))+"</div>"
        +'<div class="btns">'+(man?'<button data-hed="'+x.hid+'">Popraw</button>':'<button class="pri" data-hopen="'+x.hid+'">Zobacz zadania</button>')+'<button data-hdel="'+x.hid+'">Usuń</button></div></div>'}).join("")}
  setHTML($("studyBody"),h);$("study").scrollTop=0;
  document.querySelectorAll("#studyBody .hch").forEach(el=>drawTrend(el,gr.filter(x=>sheetOf(x).level===el.dataset.lv).reverse(),el.dataset.lv))}
/* tabela wyników z uwzględnieniem trudności: osobno poziom podstawowy i rozszerzony (osobne skale), od najnowszych */
function histDiffHTML(a){const b=["podstawowy","rozszerzony"].map(lv=>{
    const l=a.filter(x=>sheetOf(x).level===lv).map(x=>{const sh=sheetOf(x),r=examPct(x),d=sheetDiff(sh);return d===null||!r.m?null:{x,sh,r,d,v:adjPct(r.p/r.m,d)}}).filter(Boolean);if(!l.length)return"";
    const av=k=>Math.round(l.reduce((s,q)=>s+k(q),0)/l.length);
    return'<div class="hdt"><table><caption>Poziom '+lv+'</caption><thead><tr><th scope="col">Arkusz</th><th scope="col">Trudność</th><th scope="col">Wynik</th><th scope="col">Po korekcie</th></tr></thead><tbody>'
      +l.map(q=>'<tr><td>'+esc(q.sh.sheet)+'<span class="xmeta">'+esc(new Date(q.x.end||q.x.hid).toLocaleDateString("pl-PL"))+"</span></td><td>"+q.d+"</td><td>"+q.r.pct+"%</td><td><b>"+q.v+"%</b></td></tr>").join("")
      +(l.length>1?'</tbody><tfoot><tr><th scope="row">Średnio</th><td>'+av(q=>q.d)+"</td><td>"+av(q=>q.r.pct)+"%</td><td><b>"+av(q=>q.v)+"%</b></td></tr></tfoot>":"</tbody>")+"</table></div>"}).join("");
  return b?'<div class="card hdc"><b>Wyniki z uwzględnieniem trudności</b><p class="xmeta">Wynik przeliczony na przeciętny arkusz formuły 2023 (trudność 50). To szacunek.</p>'+b+"</div>":""}
/* wykres trendu: oś Y 0–100 %, punkty w kolejności rozwiązania, linia progu dla podstawy, wartość przy ostatnim punkcie */
function drawTrend(el,e,lv){el._w=el.clientWidth;const W=Math.max(240,el.clientWidth||600),H=180,L=38,R=18,T=18,B=26,iw=W-L-R,ih=H-T-B,Y=v=>T+ih*(1-v/100);
  const P=e.map((x,i)=>{const r=examPct(x);return{x:L+(e.length===1?iw/2:iw*i/(e.length-1)),y:Y(r.pct),r,e:x}});
  let s='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+" "+H+'" role="img" aria-label="Wynik procentowy kolejnych arkuszy, poziom '+lv+'">';
  [0,50,100].forEach(v=>{s+='<line class="tg" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text class="tl" x="'+(L-7)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+"%</text>"});
  if(lv==="podstawowy")s+='<line class="tp" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(PASS_PCT)+'" y2="'+Y(PASS_PCT)+'"/><text class="tl" x="'+(L+4)+'" y="'+(Y(PASS_PCT)-5)+'">próg '+PASS_PCT+"%</text>";
  if(P.length>1)s+='<polyline class="tln" points="'+P.map(p=>p.x.toFixed(1)+","+p.y.toFixed(1)).join(" ")+'"/>';
  P.forEach(p=>{s+='<circle class="tdt" cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="4.5"/>'});
  const lp=P[P.length-1];s+='<text class="tv" x="'+lp.x.toFixed(1)+'" y="'+(lp.y<T+16?lp.y+20:lp.y-11).toFixed(1)+'" text-anchor="'+(P.length>1?"end":"middle")+'">'+lp.r.pct+"%</text>";
  s+='<text class="tl" x="'+P[0].x.toFixed(1)+'" y="'+(H-6)+'" text-anchor="'+(P.length>1?"start":"middle")+'">'+dShort(P[0].e.end||P[0].e.hid)+"</text>";
  if(P.length>1)s+='<text class="tl" x="'+lp.x.toFixed(1)+'" y="'+(H-6)+'" text-anchor="end">'+dShort(lp.e.end||lp.e.hid)+"</text>";
  P.forEach((p,i)=>{s+='<circle class="thit" data-i="'+i+'" cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="14"/>'});   // pole trafienia większe niż punkt
  el.innerHTML=s+'</svg><div class="ttip" hidden></div>';
  const tip=el.querySelector(".ttip"),show=i=>{const p=P[i],sh=sheetOf(p.e);
    tip.innerHTML="<b>"+p.r.pct+"%</b> · "+p.r.p+" / "+p.r.m+" pkt<br>"+esc(sh.sheet)+"<br>"+esc(histDate(p.e));tip.hidden=false;
    el.querySelectorAll(".tdt").forEach((c,k)=>c.classList.toggle("on",k===i));
    const w=tip.offsetWidth;tip.style.left=Math.max(0,Math.min(p.x-w/2,W-w))+"px";tip.style.top=Math.max(0,p.y-tip.offsetHeight-12)+"px"},
    hide=()=>{tip.hidden=true;el.querySelectorAll(".tdt.on").forEach(c=>c.classList.remove("on"))};
  el.onpointerover=ev=>{const c=ev.target.closest(".thit");if(c)show(+c.dataset.i)};
  el.onpointerout=ev=>{if(ev.pointerType==="mouse"&&ev.target.closest(".thit"))hide()};
  el.onclick=ev=>{const c=ev.target.closest(".thit");if(c)show(+c.dataset.i);else hide()}}
function openHist(hid){let x=loadHist().find(v=>String(v.hid)===String(hid));if(!x||isMan(x))return;x=JSON.parse(JSON.stringify(x));x.ids=x.ids.filter(id=>byId[id]);x.pts=x.pts||{};x.auto=x.auto||{};x.ans=x.ans||{};x.hist=true;X=x;renderExamResult()}
function histClick(e){const b=e.target.closest("button");if(!b)return;
  if(b.id==="hClose"){closeStudy();updExamBtn();return}
  if(b.id==="hAdd"){openMan();return}if(b.id==="hmX"){closeMan();return}
  if(b.dataset.hed){const x=loadHist().find(v=>String(v.hid)===b.dataset.hed);if(x)openMan(x);return}
  if(b.dataset.hopen){openHist(b.dataset.hopen);return}
  if(b.dataset.hdel){if(!confirm("Usunąć ten arkusz z historii? Tego nie da się cofnąć."))return;histDel(+b.dataset.hdel);renderHistory();updExamBtn()}}

/* =====================================================================
   7d. OCENA AI ZADAŃ OTWARTYCH (Cloudflare Workers AI, folder ai-worker/)
      - przed pierwszą oceną uczeń akceptuje zasady (okno #aiBg); bez tego nic nie jest wysyłane, także po arkuszu,
      - tryb nauki: „Oceń z AI” po niezaliczonym wyniku (albo przy dowodzie) – jedno zapytanie,
      - arkusz: po zakończeniu wszystkie niezaliczone zadania otwarte (bez luk) i dowody z treścią – jedno zapytanie,
        punkty z AI wpisywane jako propozycja (lista punktów działa dalej), ocena zapisana w X.ai (też w historii),
      - limit jest wspólny dla wszystkich i pilnuje go serwer; po wyczerpaniu przyciski są wyłączone do odnowienia puli.
   ===================================================================== */
const AI_STATUS={pelne:"rozwiązanie pełne",bledne:"jest błąd",niedokonczone:"niedokończone",brak:"brak rozwiązania do oceny"};
let aiBusy=false,aiRun=null;                    // aiRun: arkusz w trakcie oceny {hid, ids}
const aiWaits=(x,id)=>!!aiRun&&x.hid===aiRun.hid&&(id===undefined||aiRun.ids.includes(id));
const aiSpin=t=>'<span class="krec" aria-hidden="true"></span> '+t;
/* zasady oceny AI: aiConsent() zwraca true po akceptacji (od razu, jeśli była wcześniej) */
const aiAgreed=()=>store.get(AI_OK_KEY)===String(AI_OK_VER);
let aiAsk=null;
function aiConsent(){if(aiAgreed())return Promise.resolve(true);const from=document.activeElement;
  return new Promise(res=>{aiAsk=ok=>{aiAsk=null;$("aiBg").hidden=true;if(ok)store.set(AI_OK_KEY,String(AI_OK_VER));if(from&&from.isConnected)from.focus({preventScroll:true});res(ok)};
    $("aiAge").checked=false;$("aiYes").disabled=true;$("aiBg").hidden=false;$("aiBg").firstElementChild.scrollTop=0;$("aiAge").focus({preventScroll:true})})}
function bindAi(){store.del(AI_DEV_KEY);const bg=$("aiBg");
  $("aiAge").onchange=e=>{$("aiYes").disabled=!e.target.checked};$("aiYes").onclick=()=>aiAsk&&$("aiAge").checked&&aiAsk(true);$("aiNo").onclick=()=>aiAsk&&aiAsk(false);bg.addEventListener("mousedown",e=>{if(e.target===bg&&aiAsk)aiAsk(false)});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!bg.hidden&&$("prBg").hidden&&aiAsk){e.stopImmediatePropagation();aiAsk(false)}},true);
  $("aiOff").onclick=()=>{store.del(AI_OK_KEY);privAi()}}
/* w oknie „Prywatność”: czy zasady są zaakceptowane */
function privAi(){const on=aiAgreed();$("aiOff").hidden=!on;$("aiOffT").textContent=on?"Zasady oceny AI są zaakceptowane na tym urządzeniu.":"Ocena AI jest wyłączona, dopóki nie zaakceptujesz jej zasad."}
/* wspólna dzienna pula ocen: aiLim.until – do kiedy ocena jest niedostępna (ms), aiLim.t – ostatnie sprawdzenie */
const aiLim={t:0,until:0};
const aiEmpty=()=>Date.now()<aiLim.until;
const aiEmptyMsg=()=>"Ocena AI jest teraz niedostępna – dzisiejsza wspólna pula ocen się skończyła. Wróci po "+new Date(aiLim.until).toLocaleTimeString("pl-PL",{hour:"2-digit",minute:"2-digit"})+".";
function aiSetEmpty(reset){const t=Date.parse(reset);aiLim.until=t>Date.now()?t:Date.now()+36e5;aiLimUI()}
async function aiCheck(){if(navigator.onLine===false||aiEmpty()||Date.now()-aiLim.t<3e5){aiLimUI();return}aiLim.t=Date.now();
  try{const r=await fetch(AI_URL+"/limity"),d=await r.json();if(d.dostepna===false)aiSetEmpty(d.reset)}catch(e){}}
/* wyłącza widoczne przyciski oceny i pisze dlaczego */
function aiLimUI(){if(!aiEmpty()||aiBusy)return;
  const b=$("sAi");if(b&&!b.disabled){b.disabled=true;aiMsg(b,aiEmptyMsg())}
  showScore()}
function aiMsg(b,m){let el=$("sAiMsg");if(!el){el=document.createElement("div");el.id="sAiMsg";el.className="aimsg";el.setAttribute("role","status");b.insertAdjacentElement("afterend",el)}el.textContent=m}
const aiText=s=>String(s||"").replace(/\[\[FIG:[^\]]+\]\]/g,"(rysunek)");
/* ile wymaganych wartości z klucza (np. „b=12, c=32”) uczeń podał poprawnie w wyniku – twarde minimum punktów
   w pośredniku (lżejszy model potrafi przeoczyć sam wynik, gdy pole obliczeń jest puste) */
function partialHits(user,correct){const C=answerItems(correct);if(C.length<2||!String(user||"").trim())return null;
  const U=answerItems(user),used=new Set();let k=0;
  C.forEach(c=>{const j=U.findIndex((u,i)=>!used.has(i)&&(!u.lab||!c.lab||u.lab===c.lab)&&(u.lab||c.lab?true:U.length===C.length)&&sameOne(u.val,c.val));if(j>=0){used.add(j);k++}});
  return{k,n:C.length}}
function aiItem(t,result,work){const h=t.type==="open"?partialHits(result,t.answer):null;
  return{id:t.id,hitK:h?h.k:0,hitN:h?h.n:0,question:aiText(t.question),points:t.points,answer:t.type==="proof"?"(dowód)":aiText(t.answer),solution:aiText(t.solution),result:String(result||""),work:String(work||"")}}
async function aiFetch(make){
  const net=m=>{const e=new Error(m);e.net=true;return e};   // błąd sieci – po odzyskaniu zasięgu można ponowić automatycznie
  if(navigator.onLine===false)throw net("Brak internetu – ocena AI wymaga połączenia.");
  if(!await Promise.race([loadSolutions(),new Promise(r=>setTimeout(r,30000,false))]))throw net("Nie udało się wczytać rozwiązań potrzebnych do oceny – sprawdź internet.");
  const items=make();
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),90000);
  try{const r=await fetch(AI_URL+"/ocen",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items}),signal:ac.signal});
    let d={};try{d=await r.json()}catch(e){}
    if(d.limit)aiSetEmpty(d.reset);
    if(!r.ok||!Array.isArray(d.oceny))throw new Error(d.limit?aiEmptyMsg():d.error||"Ocena AI jest chwilowo niedostępna. Spróbuj za chwilę.");
    return d}
  catch(e){throw e.name==="AbortError"?net("Ocena AI trwa zbyt długo – spróbuj ponownie."):e instanceof TypeError?net("Nie udało się połączyć z oceną AI – sprawdź internet."):e}
  finally{clearTimeout(tm)}}
/* wynik oceny: punkty, status, cytat z błędem, wyjaśnienie, dalsze kroki (wzory LaTeX przez MathJax) */
function aiHTML(o,max){const lines=s=>String(s||"").split("\n").map(l=>l.trim()).filter(Boolean).map(l=>'<div class="ln">'+esc(l)+"</div>").join("");
  return'<div class="aib '+esc(o.status||"")+'"><div class="aih"><b>Ocena AI: '+(o.punkty|0)+" / "+max+' pkt</b><span class="hz">'+esc(AI_STATUS[o.status]||o.status||"")+"</span></div>"
    +(o.blad?'<div class="aiq"><b>Prawdopodobny błąd:</b> „'+esc(o.blad)+"”</div>":"")
    +(o.wyjasnienie?'<div class="aie">'+lines(o.wyjasnienie)+"</div>":"")
    +(o.dalej?"<details open><summary>"+(o.status==="bledne"?"Poprawne rozwiązanie od tego miejsca":o.status==="niedokonczone"?"Jak dokończyć":"Rozwiązanie krok po kroku")+'</summary><div class="aid">'+lines(o.dalej)+"</div></details>":"")
    +'<div class="aim">Oceniła sztuczna inteligencja (model gpt-oss-120b). Może się mylić, a punkty nie są oficjalnym wynikiem – porównaj z rozwiązaniem.</div></div>'}
/* podpowiedź w polu rozwiązania (tryb nauki / arkusz); na telefonie krótsza, żeby mieściła się w całości */
const aiHint=study=>innerWidth<=640?"Twoje rozwiązanie (nieobowiązkowe) – "+(study?"AI je oceni i wskaże błąd":"po zakończeniu arkusza oceni je AI")
  :"Twoje rozwiązanie (nieobowiązkowe): wpisz obliczenia, do których udało się dojść – "+(study?"AI oceni je, "+study:"po zakończeniu arkusza oceni je AI");
/* pole, którego treść ocenia AI: znaczek w prawym górnym rogu */
function aiField(ta){return'<div class="aifld">'+ta+'<span class="aiic" title="To pole może ocenić AI" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M10 3l2.1 5.9L18 11l-5.9 2.1L10 19l-2.1-5.9L2 11l5.9-2.1z"/><path d="M19 2l.9 2.6 2.6.9-2.6.9L19 9l-.9-2.6-2.6-.9 2.6-.9z"/></svg>AI</span></div>'}
/* przy polach, których treść może trafić do AI */
function aiPrivHTML(exam){return'<p class="aipr">'+(exam?"Po zakończeniu arkusza wpisana treść może zostać wysłana do oceny przez sztuczną inteligencję (Cloudflare Workers AI) – tylko po akceptacji zasad.":"„Oceń z AI” wysyła wpisaną treść do sztucznej inteligencji (Cloudflare Workers AI).")+' Nie wpisuj danych osobowych. <button type="button" class="lnk" data-priv>Zasady i prywatność</button></p>'}
function aiBarHTML(any){return'<div class="aibar" id="sAiBox"><button id="sAi">Oceń z AI</button><span class="xmeta">'+(any?"AI oceni wpisane rozwiązanie, wskaże błąd albo poprowadzi dalej.":"Wpisz swoje obliczenia w polu „Twoje rozwiązanie” powyżej, a AI je oceni.")+"</span></div>"}
/* ocena AI w miejscu przycisku; wzory składane tylko w niej (rozwiązanie wyżej jest już złożone) */
function aiStudyShow(o){S.ai=o;const box=$("sAiBox"),w=$("sWork");if(w)w.disabled=true;if(!box)return;
  const node=document.createElement("div");node.className="aiw";node.innerHTML=aiHTML(o,S.list[S.i].points);box.replaceWith(node);typeset(node)}
async function aiStudy(b){if(aiBusy||!S)return;const t=S.list[S.i],w=$("sWork"),work=w?w.value.trim():"",res=$("sIn")?$("sIn").value.trim():"";
  const msg=m=>aiMsg(b,m);
  if(!work&&!res){msg("Wpisz najpierw swoje rozwiązanie (albo chociaż wynik).");if(w){w.disabled=false;w.focus()}return}
  if(aiEmpty()){aiLimUI();return}
  if(!await aiConsent()){msg("Bez akceptacji zasad nic nie zostało wysłane.");return}
  if(aiBusy||!S||S.list[S.i]!==t||!b.isConnected)return;
  aiBusy=true;b.disabled=true;b.textContent="Oceniam…";msg("");
  try{const d=await aiFetch(()=>[aiItem(t,res,work)]),o=d.oceny[0];if(!S||S.list[S.i]!==t)return;
    if(w)w.disabled=true;const full=o.punkty>=t.points;
    if(t.type==="proof"&&!S.answered){S.fin={k:"ai",o,ok:full};finishItem(full,aiHTML(o,t.points));return}
    aiStudyShow(o);
    if(full){const r=S.res[S.res.length-1];if(r&&r.t===t&&!r.ok){r.ok=true;recordResult(t.id,true,true);const fb=document.querySelector("#sFb .fb");if(fb)fb.className="fb good"}}}
  catch(e){b.disabled=aiEmpty();b.textContent=aiEmpty()?"Oceń z AI":"Spróbuj ponownie";msg(e.message)}
  finally{aiBusy=false}}
/* arkusz: które zadania wysłać (niezaliczone otwarte – bez luk – i dowody, z wpisaną treścią) */
function aiExamItems(){return X.ids.filter(id=>{const t=byId[id];if((X.ai&&X.ai[id])||(X.pts[id]||0)>=t.points)return false;
  const w=String((X.work&&X.work[id])||"").trim(),a=X.ans[id];
  if(t.type==="proof")return!!String(a||"").trim();
  return t.type==="open"&&!blankParts(t)&&X.auto[id]===false&&(!!w||(!Array.isArray(a)&&!!String(a||"").trim()))})}
function aiExamStatus(){if(!X||!X.done||aiWaits(X))return"";const n=aiExamItems().length;if(!n)return"";
  const low="Wynik może być zaniżony: AI nie oceniła jeszcze "+n+" "+(n===1?"zadania":"zadań")+".",bar=(m,b)=>'<div class="aibar"><span class="xmeta"><b>'+low+"</b>"+(m?" "+esc(m):"")+"</span>"+(b?'<button id="xAiGo">'+b+"</button>":"")+"</div>";
  if(aiEmpty())return bar(aiEmptyMsg()+" Punkty za zadania otwarte możesz ustawić ręcznie.");
  return X.aiErr?bar(X.aiErr,"Spróbuj ponownie"):bar("","Oceń z AI")}
async function aiExam(manual){if(aiBusy||!X||!X.done)return;const ids=aiExamItems();if(!ids.length)return;
  if(!manual&&(X.aiTried||!SET.ai||!aiAgreed()))return;   // bez akceptacji zasad zostaje przycisk „Oceń z AI”
  const x=X;if(aiEmpty()){aiLimUI();return}
  if(!aiAgreed()&&!await aiConsent())return;if(aiBusy||X!==x)return;x.aiTried=true;
  aiBusy=true;aiRun={hid:x.hid,ids};showScore();ids.forEach(showCard);let oc=[],err=null;
  try{const d=await aiFetch(()=>ids.map(id=>byId[id].type==="proof"?aiItem(byId[id],"",x.ans[id]):aiItem(byId[id],x.ans[id],x.work&&x.work[id])));
    oc=d.oceny.filter(o=>byId[o.id]&&ids.includes(o.id));oc.forEach(o=>recordResult(o.id,o.punkty>=byId[o.id].points,true,true))}
  catch(e){err=e}
  finally{aiBusy=false;aiRun=null}
  const put=y=>{y.aiTried=true;y.ai=y.ai||{};oc.forEach(o=>{y.ai[o.id]=o;y.pts[o.id]=o.punkty});delete y.aiErr;delete y.aiNet;if(err){y.aiErr=err.message;y.aiNet=!!err.net}};
  if(X&&X.done&&X.hid===x.hid){put(X);saveExam();aiApplyExam(ids);return}   // ten sam wynik na ekranie (także otwarty ponownie z historii)
  /* wynik zamknięto w trakcie oceny – punkty i tak trafiają do historii (o ile wpisu nie usunięto) */
  const e=rawHist().find(v=>v.hid===x.hid),s=loadExam();
  if(e){const y=JSON.parse(JSON.stringify(e));put(y);histPut(y)}
  if(s&&s.hid===x.hid){put(s);store.set(EXAM_KEY,JSON.stringify(s))}
  if(HV&&!X&&!$("study").hidden&&!$("hmF")){const y=$("study").scrollTop;renderHistory();$("study").scrollTop=y}
  else if(X&&X.done&&!X.hist)aiExam()}   // w międzyczasie zakończono kolejny arkusz
/* po ocenie odświeżamy tylko ocenione karty, sumę i pasek stanu (bez przebudowy i ponownego składu MathJax całego wyniku) */
function aiApplyExam(ids){if(!$("xScore")){renderExamResult();return}showScore();
  const nodes=[];ids.forEach(id=>{showCard(id);const o=X.ai&&X.ai[id],t=byId[id],c=document.querySelector('.xr[data-xr="'+CSS.escape(id)+'"]');if(!o||!c)return;
    const w=c.querySelector(".aiw");if(w){clearMath(w);w.innerHTML=aiHTML(o,t.points);nodes.push(w)}
    if((X.pts[id]||0)>=t.points){const ov=c.querySelector(".ovr");if(ov)ov.remove()}});
  if(nodes.length)typeset(nodes)}
/* telefon odzyskał zasięg / wrócono do aplikacji – ponów ocenę arkusza, która nie doszła z powodu sieci */
function aiRetryNet(){if(X&&X.done&&X.aiErr&&X.aiNet&&!aiBusy&&!document.hidden&&navigator.onLine!==false&&$("xAiSt"))aiExam(true)}

/* =====================================================================
   7e. SYNCHRONIZACJA MIĘDZY URZĄDZENIAMI (bez kont – kod łączący; serwer: ai-worker/src/sync.js)
      - przesyłane: zrobione zadania, wyniki (z „do powtórki”), historia arkuszy z odpowiedziami, lista wydruków, ustawienia, dni dziennego celu;
        NIE: rozpoczęty arkusz, filtry, identyfikator urządzenia dla ocen AI, dane edytora,
      - każda zmiana trafia do kolejki SYNC_Q_KEY {klucz: chwila zmiany}; klucze: d:<id>, r:<id>, h:<hid>, p:<id wydruku>, s:<ustawienie>, g:<data>,
      - wysyłane są tylko zmiany z kolejki, odbierane tylko nowsze niż SYNC.rev; konflikty rozstrzyga serwer (nowsza zmiana; dni celu są sumowane),
      - przy łączeniu wszystko, co jest w urządzeniu, trafia do kolejki – postępy się sumują,
      - wysyłka: start strony, kilka sekund po zmianie, wyjście z karty i powrót, odzyskanie internetu (bez odpytywania w tle),
      - dane z serwera są przepisywane pole po polu (syncClean*) – kod mógł dać ktoś obcy.
   ===================================================================== */
const SYNC_KEY="cke_sync_v1";                  // localStorage: {code, rev, at, start, p} – jest = synchronizacja włączona
const SYNC_Q_KEY="cke_sync_q_v1";              // localStorage: kolejka niewysłanych zmian
const SYNC_ABC="0123456789ABCDEFGHJKMNPQRSTVWXYZ";   // bez I, L, O, U – mylą się przy przepisywaniu
let syncBusy=false,syncAgain=false,syncT=0,syncErr="",syncMsg="",syncLast=0,syncFails=0;
const readObj=k=>{try{const o=JSON.parse(store.get(k)||"null");return o&&typeof o==="object"&&!Array.isArray(o)?o:null}catch(e){return null}};
const syncState=()=>{const s=readObj(SYNC_KEY);return s&&syncCode(s.code)?s:null};
const syncQueue=()=>readObj(SYNC_Q_KEY)||{};
const syncPutQueue=q=>store.set(SYNC_Q_KEY,JSON.stringify(q));
/* kod z pola: także cały link, małe litery, spacje, O zamiast 0, I/L zamiast 1 */
function syncCode(v){let s=String(v||"");const m=s.match(/sync=([^&\s]+)/i);if(m)s=m[1];
  s=s.toUpperCase().replace(/[\s\-–—]/g,"").replace(/O/g,"0").replace(/[IL]/g,"1");return/^[0-9A-HJKMNP-TV-Z]{16}$/.test(s)?s:""}
const syncFmt=c=>c.match(/.{4}/g).join("-");
function syncNewCode(){return[...crypto.getRandomValues(new Uint8Array(16))].map(b=>SYNC_ABC[b&31]).join("")}
const syncLink=c=>location.href.split(/[?#]/)[0]+"#sync="+syncFmt(c);

/* zapisz zmianę do kolejki (nic nie robi, gdy synchronizacja jest wyłączona) */
const SYNC_LVL={p:1,s:2,g:2};                  // od której wersji serwera (pole p odpowiedzi) wolno wysyłać te klucze
function syncMark(...keys){const s=syncState();if(s)keys=keys.filter(k=>(SYNC_LVL[k[0]]||0)<=(s.p||0));   // czego serwer jeszcze nie zna, dołączy później syncMore
  if(!keys.length||!s)return;const q=syncQueue();keys.forEach(k=>{q[k]=Math.max(Date.now(),(q[k]||0)+1)});syncPutQueue(q);syncSoon(4000);syncButton()}
function syncSoon(ms){clearTimeout(syncT);syncT=setTimeout(()=>syncRun(),ms)}
function syncAll(){const q={},now=Date.now();done.forEach(id=>{q["d:"+id]=now});
  Object.keys(results).forEach(id=>{const r=results[id];if(r)q["r:"+id]=r.u||r.t||1});
  rawHist().forEach(e=>{q["h:"+e.hid]=e.mt||e.end||e.hid});return q}
function syncItem(k,t){const id=k.slice(2);
  if(k[0]==="d")return{k,t,v:done.has(id)?1:0};
  if(k[0]==="r")return{k,t,v:results[id]||{n:0,ok:1,t:0}};   // n i t równe 0 = wynik wyczyszczony
  if(k[0]==="p"){const p=loadPrints().find(x=>x.id===id);return{k,t,v:p?{...p,id:undefined}:null}}
  if(k[0]==="s")return Object.hasOwn(SET_DEF,id)&&!SET_LOCAL.includes(id)?{k,t,v:SET[id]}:null;
  if(k[0]==="g")return{k,t,v:dayItem(id)};
  return{k,t,v:rawHist().find(e=>String(e.hid)===id)||null}}

const syncId=id=>typeof id==="string"&&/^[\w.-]{1,120}$/.test(id)&&!(id in Object.prototype);
const syncNum=v=>typeof v==="number"&&isFinite(v)?v:0;
const syncStr=v=>typeof v==="string"?v.slice(0,20000):"";
function syncMap(o,f){const r={};if(o&&typeof o==="object")Object.keys(o).forEach(id=>{if(syncId(id)){const v=f(o[id]);if(v!==undefined)r[id]=v}});return r}
function syncCleanRes(v){const r={n:syncNum(v.n),ok:v.ok?1:0,t:syncNum(v.t)};if(v.skip)r.skip=1;if(v.u)r.u=syncNum(v.u);return r}
function syncCleanExam(v){const x={k:syncStr(v.k),ids:(Array.isArray(v.ids)?v.ids:[]).filter(syncId),hid:syncNum(v.hid),start:syncNum(v.start),end:syncNum(v.end),dur:syncNum(v.dur),done:true,timeUp:!!v.timeUp,
    ans:syncMap(v.ans,a=>Array.isArray(a)?a.slice(0,30).map(syncStr):syncStr(a)),pts:syncMap(v.pts,syncNum),auto:syncMap(v.auto,a=>a===null?null:!!a)};
  if(v.nt)x.nt=true;if(v.pz)x.pz=syncNum(v.pz);if(v.mt)x.mt=syncNum(v.mt);if(v.aiTried)x.aiTried=true;if(v.aiErr){x.aiErr=syncStr(v.aiErr);x.aiNet=!!v.aiNet}
  if(v.work)x.work=syncMap(v.work,syncStr);
  if(v.ai)x.ai=syncMap(v.ai,o=>o&&typeof o==="object"?{id:syncStr(o.id),punkty:syncNum(o.punkty),status:syncStr(o.status),blad:syncStr(o.blad),wyjasnienie:syncStr(o.wyjasnienie),dalej:syncStr(o.dalej)}:undefined);
  return x}

function syncCleanPrint(id,v){if(!v||typeof v!=="object"||!Array.isArray(v.ids))return null;const ids=v.ids.filter(syncId),k=syncStr(v.k),nr=Math.floor(syncNum(v.nr));
  if(!ids.length||nr<1||prnHash(ids)!==id)return null;
  return{nr,name:syncStr(v.name).slice(0,120)||"Zestaw zadań",own:cleanName(syncStr(v.own)),k:Object.hasOwn(SHEETS,k)||isRand({k})?k:"",level:["podstawowy","rozszerzony"].includes(v.level)?v.level:"",grid:!!v.grid,card:!!v.card,t:syncNum(v.t),mt:syncNum(v.mt),ids,id}}
/* pierwszy kontakt z serwerem, który zna więcej (p: was -> lvl): wydruki, ustawienia i dni stąd do kolejki (przed syncApply – wtedy o konflikcie
   decyduje serwer), a gdy starsza wersja strony mogła już pominąć cudze (rev>0) – pobranie całości jeszcze raz.
   Ustawienia domyślne, których nikt nie zmieniał, nie są wysyłane, żeby nowe urządzenie nie nadpisało wybranych na innym. */
function syncMore(q,was,lvl){if(was<1)loadPrints().forEach(p=>{q["p:"+p.id]=p.mt||p.t||1});if(was>1||lvl<2)return;
  const tm=readObj(SET_T_KEY)||{},o=dayLoad();Object.keys(SET_DEF).forEach(k=>{if(!SET_LOCAL.includes(k)&&(syncNum(tm[k])||SET[k]!==SET_DEF[k]))q["s:"+k]=syncNum(tm[k])||1});
  new Set([...Object.keys(o.h),...Object.keys(o.c)]).forEach(d=>{q["g:"+d]=d===o.d?Date.now():Date.parse(d)||1})}

/* zmiany z serwera -> pamięć urządzenia; klucze zmienione tu w międzyczasie (nadal w kolejce) zostają – pójdą w następnej wysyłce */
function syncApply(items,force){const q=force?{}:syncQueue();items=(Array.isArray(items)?items:[]).filter(it=>it&&typeof it.k==="string"&&!(it.k in q));if(!items.length)return true;
  loadDone();loadResults();histMem=null;                      // inna karta mogła coś zapisać
  let nd=0,h=rawHist().slice(),nh=0,pr=loadPrints(),np=0;const res=[],st={},days=[];
  items.forEach(it=>{const id=it.k.slice(2),v=it.v;
    if(it.k[0]==="d"&&syncId(id)){if(v)done.add(id);else done.delete(id);nd++}
    else if(it.k[0]==="r"&&syncId(id)&&v&&typeof v==="object"){if(syncNum(v.n)||syncNum(v.t))results[id]=syncCleanRes(v);else delete results[id];res.push(id)}
    else if(it.k[0]==="s"){if(Object.hasOwn(SET_DEF,id)&&!SET_LOCAL.includes(id)&&readSet(JSON.stringify({[id]:v}))[id]===v)st[id]=v}
    else if(it.k[0]==="g")days.push([id,v]);
    else if(it.k[0]==="p"){const p=syncCleanPrint(id,v);if(!p&&v)return;np++;pr=pr.filter(x=>x.id!==id);if(p)pr.push(p)}
    else if(it.k[0]==="h"){nh++;h=h.filter(e=>String(e.hid)!==id);if(v&&typeof v==="object"&&String(v.hid)===id)h.push(syncCleanExam(v));syncExam(id,h[h.length-1])}});
  let ok=true;
  if(nd)ok=saveDone()&&ok;if(res.length)ok=store.set(RES_KEY,JSON.stringify(results))&&ok;
  if(nh){h.sort((a,b)=>a.hid-b.hid);histMem=h;ok=store.set(HIST_KEY,JSON.stringify(h))&&ok;updExamBtn();if(HV&&!X&&!$("study").hidden&&!$("hmF"))renderHistory()}   // otwarty formularz wyniku zostaje
  if(np){ok=putPrints(pr)&&ok;prnShown();if(!$("goBg").hidden&&goMode==="print")renderPrints()}
  if(Object.keys(st).some(k=>SET[k]!==st[k])){ok=saveSets(st,true)&&ok;applyLook()}   // przed dniami: dzisiejszy dzień bierze cel z ustawień
  if(days.length){const o=dayLoad();days.forEach(x=>dayMerge(o,...x));ok=dayPut(o)&&ok}
  if((Object.keys(st).length||days.length)&&!$("seBg").hidden&&!$("seBody").querySelector("[data-arm]"))renderSet();
  if(nd||res.length)syncRefresh(new Set(res));
  return ok}
/* ten sam arkusz otwarty na ekranie wyniku albo zapamiętany pod „Wynik arkusza” */
function syncExam(id,e){const gone=!e||String(e.hid)!==id,x=loadExam();
  if(x&&x.done&&String(x.hid)===id){if(gone)store.del(EXAM_KEY);else store.set(EXAM_KEY,JSON.stringify(e))}
  if(!gone&&X&&X.done&&String(X.hid)===id&&!aiBusy)Object.assign(X,JSON.parse(JSON.stringify(e)))}
/* odświeżenie listy bez skoku strony: pełne filtrowanie tylko na górze listy, niżej – same karty */
function syncRefresh(res){if(F.status!==ALL&&window.scrollY<600&&$("study").hidden){applyFilters();return}
  document.querySelectorAll("#list .card").forEach(c=>{const id=c.dataset.id,d=isDone(id);c.classList.toggle("dn",d);const i=c.querySelector(".chk input");if(i)i.checked=d;
    if(res.has(id)&&inReview(id)!==!!c.querySelector("[data-unrev]"))redrawCard(c)});
  updateProgress()}

async function syncPost(path,body){const s=JSON.stringify(body),ac=new AbortController(),tm=setTimeout(()=>ac.abort(),30000);
  try{if(navigator.onLine===false)throw new Error("Brak internetu – zmiany wyślą się później.");
    let r;try{r=await fetch(AI_URL+path,{method:"POST",headers:{"Content-Type":"application/json"},body:s,signal:ac.signal,keepalive:document.hidden&&s.length<30000})}
    catch(e){throw new Error("Brak połączenia z serwerem – zmiany wyślą się później.")}
    let d=null;try{d=await r.json()}catch(e){}
    if(!r.ok||!d){const e=new Error(d&&d.error||"Serwer synchronizacji jest chwilowo niedostępny.");e.gone=!!(d&&d.brak);throw e}
    return d}
  finally{clearTimeout(tm)}}
/* jedna wymiana: paczki z kolejki + nowości z serwera, aż nic nie zostanie; zwraca błąd albo null */
async function syncRun(){
  const s0=syncState();if(!s0)return null;if(syncBusy){syncAgain=true;return null}
  clearTimeout(syncT);syncBusy=true;syncErr="";syncUI();let err=null;
  try{for(let i=0;i<300;i++){
    let s=syncState();if(!s||s.code!==s0.code)break;
    const q=syncQueue(),items=[],sent={},drop=[];let size=0;
    for(const k of Object.keys(q)){const it=syncItem(k,q[k]),n=it?JSON.stringify(it).length:0;
      if(!it||n>480000){drop.push(k);continue}                 // brak danych albo wpis większy niż przyjmie serwer
      if(items.length&&(items.length>=400||size+n>400000))break;
      items.push(it);sent[k]=q[k];size+=n}
    const d=await syncPost("/sync",{code:s.code,start:s.start||"",rev:s.rev||0,now:Date.now(),items});
    s=syncState();if(!s||s.code!==s0.code)break;               // w trakcie odłączono urządzenie
    const nq=syncQueue();Object.keys(sent).forEach(k=>{if(nq[k]===sent[k])delete nq[k]});drop.forEach(k=>delete nq[k]);
    const was=s.p||0,full=syncNum(d.p)>was;if(full)syncMore(nq,was,d.p);
    syncPutQueue(nq);
    if(!syncApply(d.items))throw new Error("Brak miejsca w pamięci przeglądarki – nie zapisano danych z innych urządzeń.");
    if(full)s.p=d.p;const again=full&&s.rev>0;s.rev=again?0:d.rev;s.at=Date.now();delete s.start;store.set(SYNC_KEY,JSON.stringify(s));
    if(!d.more&&!again&&!Object.keys(nq).length)break}
    syncLast=Date.now();syncFails=0}
  catch(e){err=e;syncErr=e.message;
    if(e.gone&&!(syncState()||{}).start){syncOff();syncErr="Dane tego kodu usunięto z serwera – synchronizacja jest wyłączona. Postęp w tym urządzeniu został."}}
  syncBusy=false;
  if(syncAgain){syncAgain=false;if(!err)syncSoon(500)}
  // nieudana wysyłka: ponów po 5, 10, 20… s (najrzadziej co 5 min), tylko gdy karta jest widoczna i jest sieć
  if(err&&syncState()&&!document.hidden&&navigator.onLine!==false)syncSoon(Math.min(3e5,5000*2**syncFails++));
  syncUI();return err}
function syncOff(){store.del(SYNC_KEY);store.del(SYNC_Q_KEY);clearTimeout(syncT)}
/* włączenie (nowy kod) albo dołączenie; gdy się nie uda, wraca poprzedni stan */
async function syncStart(code,start){
  if(syncBusy){syncErr="Trwa wysyłanie zmian – spróbuj za chwilę.";syncUI();return}
  const os=store.get(SYNC_KEY),oq=store.get(SYNC_Q_KEY);
  loadDone();loadResults();histMem=null;
  if(!syncPutQueue(syncAll())||!store.set(SYNC_KEY,JSON.stringify({code,rev:0,start}))){syncOff();syncErr="Przeglądarka blokuje zapis danych – synchronizacja nie zadziała (np. w trybie prywatnym).";syncUI();return}
  const err=await syncRun(),s=syncState();
  if(err&&s&&s.start){syncOff();if(os)store.set(SYNC_KEY,os);if(oq)store.set(SYNC_Q_KEY,oq);
    syncErr=err.gone?"Nie ma takiego kodu. Sprawdź, czy jest dobrze przepisany.":err.message.replace(" – zmiany wyślą się później","")}
  else if(!err){syncMsg=start==="nowy"?"Synchronizacja włączona.":"Połączono – postępy z obu urządzeń są złączone.";keepStorage()}
  syncUI()}

/* kod QR z linkiem (rysowany tutaj, bez zewnętrznej usługi – kod synchronizacji nigdzie nie trafia):
   tryb bajtowy, korekcja M, wersje 1–10 (do 213 bajtów); zwraca tablicę wierszy 0/1 albo null, gdy tekst za długi */
function qrMatrix(text){
  const ECC=[0,10,16,26,18,24,16,18,22,22,26],BLK=[0,1,1,1,2,2,4,4,4,5,5],data=[...new TextEncoder().encode(text)];
  const raw=v=>{let r=(16*v+128)*v+64;if(v>1){const a=Math.floor(v/7)+2;r-=(25*a-10)*a-55;if(v>6)r-=36}return r>>3};
  let v=1;while(v<=10&&data.length+(v>9?3:2)>raw(v)-ECC[v]*BLK[v])v++;if(v>10)return null;
  const cap=raw(v)-ECC[v]*BLK[v],bits=[],put=(x,n)=>{for(let i=n-1;i>=0;i--)bits.push(x>>>i&1)};
  put(4,4);put(data.length,v>9?16:8);data.forEach(b=>put(b,8));put(0,Math.min(4,cap*8-bits.length));while(bits.length%8)bits.push(0);
  const cw=[];for(let i=0;i<bits.length;i+=8)cw.push(parseInt(bits.slice(i,i+8).join(""),2));for(let p=236;cw.length<cap;p^=253)cw.push(p);
  // Reed–Solomon w GF(256)
  const mul=(a,b)=>{let z=0;for(let i=7;i>=0;i--){z=z<<1^(z>>>7)*285;z^=(b>>>i&1)*a}return z};
  const el=ECC[v],gen=Array(el).fill(0);gen[el-1]=1;for(let i=0,r=1;i<el;i++,r=mul(r,2))for(let j=0;j<el;j++){gen[j]=mul(gen[j],r);if(j+1<el)gen[j]^=gen[j+1]}
  const nb=BLK[v],short=nb-raw(v)%nb,len=Math.floor(raw(v)/nb)-el,D=[],E=[];
  for(let i=0,k=0;i<nb;i++){const d=cw.slice(k,k+=len+(i<short?0:1)),e=Array(el).fill(0);
    d.forEach(b=>{const f=b^e.shift();e.push(0);gen.forEach((g,j)=>{e[j]^=mul(g,f)})});D.push(d);E.push(e)}
  const out=[];for(let i=0;i<=len;i++)D.forEach(d=>{if(i<d.length)out.push(d[i])});for(let i=0;i<el;i++)E.forEach(e=>out.push(e[i]));
  // stałe elementy: linie, narożniki, wzory wyrównania, wersja, format
  const n=17+4*v,M=Array.from({length:n},()=>Array(n).fill(0)),fix=M.map(r=>r.slice()),set=(x,y,d)=>{if(x>=0&&y>=0&&x<n&&y<n){M[y][x]=d?1:0;fix[y][x]=1}};
  for(let i=0;i<n;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  [[3,3],[n-4,3],[3,n-4]].forEach(([cx,cy])=>{for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4)}});
  if(v>1){const a=Math.floor(v/7)+2,st=Math.ceil((n-13)/(2*a-2))*2,P=[6];for(let p=n-7;P.length<a;p-=st)P.splice(1,0,p);
    P.forEach((cx,i)=>P.forEach((cy,j)=>{if((i===0&&j===0)||(i===0&&j===a-1)||(i===a-1&&j===0))return;
      for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(cx+x,cy+y,Math.max(Math.abs(x),Math.abs(y))!==1)}))}
  if(v>6){let r=v;for(let i=0;i<12;i++)r=r<<1^(r>>>11)*0x1F25;const b=v<<12|r;for(let i=0;i<18;i++){const x=n-11+i%3,y=Math.floor(i/3);set(x,y,b>>>i&1);set(y,x,b>>>i&1)}}
  const fmt=m=>{let r=m;for(let i=0;i<10;i++)r=r<<1^(r>>>9)*0x537;const b=(m<<10|r)^0x5412,g=i=>b>>>i&1;   // korekcja M = bity 00
    for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));
    for(let i=0;i<8;i++)set(n-1-i,8,g(i));for(let i=8;i<15;i++)set(8,n-15+i,g(i));set(8,n-8,1)};
  fmt(0);
  let k=0;for(let r=n-1;r>=1;r-=2){if(r===6)r=5;for(let q=0;q<n;q++)for(let j=0;j<2;j++){const x=r-j,y=(r+1&2)===0?n-1-q:q;if(!fix[y][x]&&k<out.length*8){M[y][x]=out[k>>3]>>>(7-(k&7))&1;k++}}}
  // maska o najmniejszej karze
  const MASK=[(x,y)=>(x+y)%2,(x,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,(x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];
  const flip=m=>{for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(!fix[y][x]&&MASK[m](x,y)===0)M[y][x]^=1};
  const cost=()=>{let s=0,dark=0;const T=M[0].map((_,x)=>M.map(r=>r[x]));
    [M,T].forEach(A=>A.forEach(r=>{const t=r.join("");(t.match(/0{5,}|1{5,}/g)||[]).forEach(z=>{s+=z.length-2});for(let i=0;i+11<=n;i++){const z=t.substr(i,11);if(z==="10111010000"||z==="00001011101")s+=40}}));
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){dark+=M[y][x];if(x&&y&&M[y][x]===M[y-1][x]&&M[y][x]===M[y][x-1]&&M[y][x]===M[y-1][x-1])s+=3}
    return s+10*Math.floor(Math.abs(dark*20-n*n*10)/(n*n))};
  let best=0,bc=Infinity;for(let m=0;m<8;m++){fmt(m);flip(m);const c=cost();if(c<bc){bc=c;best=m}flip(m)}
  fmt(best);flip(best);return M}
/* zawsze czarny na białym z marginesem 4 pól – także w ciemnym motywie, bo inaczej część aparatów go nie czyta */
function qrSVG(text){const M=qrMatrix(text);if(!M)return"";const n=M.length+8;let d="";
  M.forEach((r,y)=>r.forEach((c,x)=>{if(c)d+="M"+(x+4)+" "+(y+4)+"h1v1h-1z"}));
  return'<svg class="syqr" viewBox="0 0 '+n+" "+n+'" role="img" aria-label="Kod QR z linkiem do synchronizacji" shape-rendering="crispEdges"><rect width="'+n+'" height="'+n+'" fill="#fff"/><path fill="#000" d="'+d+'"/></svg>'}

/* przycisk i okno */
/* synchronizacja jest pierwsza w „Ustawieniach”; przycisk u góry strony pokazuje tylko, że coś się nie udało */
function syncButton(){const on=!!syncState(),err=on&&syncErr;
  $("syGo").textContent=on?"Otwórz":"Włącz";$("seSy").className="sesy"+(err?" er":on?" on":"");
  $("seSyS").textContent=err?syncErr:on?"Włączona – postęp, dni z rzędu i ustawienia są takie same na Twoich urządzeniach.":"Ten sam postęp, dni z rzędu i ustawienia na telefonie i komputerze, bez zakładania konta.";
  $("goSet").innerHTML='<span aria-hidden="true">⚙</span>Ustawienia'+(err?" !":"");$("goSet").title=err?"Synchronizacja: "+syncErr:"Synchronizacja, zrobione zadania, arkusz na czas, wygląd"}
function syncStatus(){const s=syncState();if(syncErr)return[syncErr,"er"];if(syncBusy)return["Synchronizuję…",""];if(!s)return[syncMsg,""];
  const n=Object.keys(syncQueue()).length;return[(syncMsg?syncMsg+" ":"")+(n?"Zmiany czekające na wysłanie: "+n+".":s.at?"Zsynchronizowano: "+fmtDate(s.at)+".":""),n?"":"ok"]}
let syncView="";
const syncCanShare=()=>TOUCH&&!!navigator.share;               // telefon: systemowe „Udostępnij” (komunikator, e-mail) zamiast schowka
const syncLinkLabel=()=>syncCanShare()?"Wyślij link":"Kopiuj link";
function syncDrawQr(){const d=$("syQr"),s=syncState();if(d&&d.open&&s&&!d.querySelector("svg"))d.querySelector("div").innerHTML=qrSVG(syncLink(s.code))}
/* pole kodu: myślniki i wielkie litery same, wklejony link zamieniany na kod (tylko przy pisaniu na końcu – kursor nie skacze) */
function syncTyping(e){const f=e.target,c=syncCode(f.value);if(c){if(f.value!==syncFmt(c))f.value=syncFmt(c);return}
  if(f.selectionStart!==f.value.length||e.inputType==="deleteContentBackward"||/[:/=]/.test(f.value))return;
  f.value=(f.value.toUpperCase().replace(/[^0-9A-Z]/g,"").slice(0,16).match(/.{1,4}/g)||[]).join("-")}
function syncUI(){syncButton();if($("syBg").hidden)return;const s=syncState(),view=s?"on:"+s.code:"off",box=$("syBody");
  if(view!==syncView){syncView=view;
    // telefon: QR i rzadkie akcje zwinięte, żeby okno mieściło się na ekranie; QR rysowany dopiero po rozwinięciu
    box.innerHTML=s?'<p class="appn">'+(TOUCH?"Wpisz ten kod na drugim urządzeniu albo wyślij na nie link.":"Zeskanuj kod QR aparatem telefonu albo przepisz kod na drugim urządzeniu.")+'</p><div class="syc" id="syCode">'+syncFmt(s.code)+'</div>'
        +'<div class="btns sybt"><button class="pri" data-sy="copy">Kopiuj kod</button><button data-sy="link">'+syncLinkLabel()+'</button><button data-sy="now">Synchronizuj teraz</button></div>'
        +'<details id="syQr"'+(TOUCH?"":" open")+'><summary>Kod QR</summary><div></div><p class="appn">Po zeskanowaniu naciśnij „Połącz”. Na iPhonie QR otwiera Safari – w zainstalowanej aplikacji przepisz kod ręcznie.</p></details>'
        +'<p class="appn"><b>Zapisz kod i nie udostępniaj go publicznie.</b> Kto go ma, widzi i może zmienić Twój postęp. Zgubionego nie da się odzyskać.</p>'
        +'<details><summary>Odłącz lub usuń dane</summary><div class="btns sybt"><button data-sy="off">Odłącz to urządzenie</button><button data-sy="del">Usuń dane z serwera</button></div></details>'
      :'<p class="appn">Ten sam postęp na telefonie i komputerze, bez zakładania konta: zrobione zadania, wyniki, „do powtórki”, historia arkuszy i lista wydruków. Rozpoczęty arkusz zostaje na urządzeniu, na którym go rozwiązujesz.</p>'
        +'<div class="btns sybt"><button class="pri" data-sy="new">Włącz i pokaż kod</button></div>'
        +'<label for="syIn">Mam już kod z innego urządzenia</label><div class="syr"><input type="text" id="syIn" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go"><button data-sy="join">Połącz</button></div>'
        +'<p class="appn">Na serwer (Cloudflare) trafiają: zrobione zadania, wyniki i ukończone arkusze razem z wpisanymi odpowiedziami i rozwiązaniami oraz lista wydruków z ich nazwami. Bez imienia i e-maila. Dane nieużywane przez rok są usuwane. <button type="button" class="lnk" data-priv>Prywatność</button></p>'}
  syncDrawQr();
  const[m,c]=syncStatus(),st=$("sySt");st.textContent=m;st.className="st "+c;
  box.querySelectorAll('[data-sy="new"],[data-sy="join"],[data-sy="now"],[data-sy="del"]').forEach(b=>{b.disabled=syncBusy})}
function openSync(code){syncView="";syncMsg="";$("syBg").hidden=false;syncUI();
  if(code){const s=syncState();
    if(s&&s.code===code)syncMsg="To urządzenie jest już połączone tym kodem.";
    else if(s)syncErr="To urządzenie jest połączone innym kodem. Aby użyć kodu z linku ("+syncFmt(code)+"), najpierw je odłącz.";
    else{$("syIn").value=syncFmt(code);syncMsg="Kod z linku jest wpisany. Naciśnij „Połącz”, jeśli to Twój kod – postępy z obu urządzeń się złączą."}
    syncUI();return}
  if(syncState())syncRun()}
function closeSync(){$("syBg").hidden=true;syncMsg="";if(!syncState())syncErr="";syncButton();if(!$("seBg").hidden)$("syGo").focus({preventScroll:true})}
async function syncClick(b){const a=b.dataset.sy,s=syncState();syncMsg="";
  if(a==="new")return syncStart(syncNewCode(),"nowy");
  if(a==="join"){const c=syncCode($("syIn").value);if(!c){syncErr="Kod ma 16 znaków, np. K7QM-2XRP-9DTA-WH4C.";syncUI();$("syIn").focus();return}return syncStart(c,"dolacz")}
  if(!s)return;
  if(a==="link"&&syncCanShare()){try{await navigator.share({title:"Synchronizacja – zadania maturalne",url:syncLink(s.code)});return}catch(e){if(e.name==="AbortError")return}}
  if(a==="copy"||a==="link"){const v=a==="copy"?syncFmt(s.code):syncLink(s.code),ok=await copyText(v),old=a==="copy"?"Kopiuj kod":syncLinkLabel();b.textContent=ok?"Skopiowano":"Nie udało się skopiować";setTimeout(()=>{b.textContent=old},2000);return}
  if(a==="now"){syncRun();return}
  if(a==="off"){if(!confirm("Odłączyć to urządzenie? Postęp zostanie w nim zapisany, ale nie będzie się już synchronizował."))return;syncOff();syncErr="";syncMsg="Urządzenie odłączone.";syncUI();return}
  if(a==="del"){if(!confirm("Usunąć dane z serwera? Synchronizacja wyłączy się na wszystkich urządzeniach, a postęp zostanie w każdym z nich osobno."))return;
    try{await syncPost("/sync/usun",{code:s.code});syncOff();syncErr="";syncMsg="Dane usunięte z serwera."}catch(e){syncErr="Nie usunięto danych: "+e.message.replace(" – zmiany wyślą się później","")}
    syncUI()}}
/* link …/#sync=<kod>: okno z wpisanym kodem (łączenie dopiero po kliknięciu); kod znika z paska adresu */
function syncHash(){if(!/^#sync=/i.test(location.hash))return;const c=syncCode(location.hash);clearHash();openSync(c);if(!c){syncErr="Link zawiera niepoprawny kod.";syncUI()}}
function initSync(){
  $("syGo").onclick=()=>openSync();$("syClose").onclick=closeSync;$("syBg").addEventListener("click",e=>{if(e.target===$("syBg")){closeSync();return}const b=e.target.closest("[data-sy]");if(b)syncClick(b)});
  $("syBg").addEventListener("toggle",syncDrawQr,true);$("syBg").addEventListener("input",e=>{if(e.target.id==="syIn")syncTyping(e)});
  $("syBg").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="syIn"&&!syncBusy)$("syBg").querySelector('[data-sy="join"]').click()});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("syBg").hidden)closeSync()});
  window.addEventListener("hashchange",syncHash);
  window.addEventListener("online",()=>{syncFails=0;if(syncState())syncSoon(1500)});   // „online” bywa zgłaszane chwilę przed działającą siecią
  window.addEventListener("storage",e=>{if(e.key===SYNC_KEY||e.key===null)syncUI()});
  document.addEventListener("visibilitychange",()=>{if(!syncState())return;const n=Object.keys(syncQueue()).length;
    if(document.hidden?n:n||syncErr||Date.now()-syncLast>30000)syncRun()});
  syncButton();if(syncState())syncSoon(800);syncHash()}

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
const EDIT_FIELDS=["formulas","section","topic","difficulty","type","points","question","options","answer","solution","has_figure","stan"];
const AI_STAN={podobne:"tylko w „Podobnych zadaniach” (jak teraz)",glowna:"sprawdzone – dodaj do zwykłych zadań",usun:"błędne – usuń ze strony"};
const EDIT_TYPES={abcd:"zamknięte A–D",pf:"prawda / fałsz",open:"otwarte",proof:"dowód"};
const EDIT_ANS_HINT={abcd:"jedna litera A–D",pf:"np. P, F, P",open:"sam goły wynik, np. $\\frac{3}{4}$ (bez komentarzy)",proof:"zostaw puste (dowód)"};
const EDIT_FILTERS=[["","wszystkie zadania"],["review","do sprawdzenia"],["nosol","brak rozwiązania"],["noans","brak odpowiedzi"],["changed","zmienione (niewyeksportowane)"],["rep","zgłoszone – otwarte"],["repall","zgłoszone – wszystkie"],["ai","ułożone przez AI"]];
const EDIT_SORTS=[["","sortuj: arkusze"],["repold","najstarsze zgłoszenia"],["repnew","najnowsze zgłoszenia"]];
const EDIT_META=(()=>{try{return JSON.parse($("editor-meta").textContent)||{}}catch(e){return{}}})();
const EDIT={on:false,open:false,cur:null,q:"",flt:"",lvl:"",sort:"",drafts:{},touched:new Set(),timer:null};
const deep=v=>v==null?v:JSON.parse(JSON.stringify(v));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const ORIG={};   // wersja z bazy – kopia powstaje dopiero przy włączeniu edytora (po wczytaniu rozwiązań)
const hasDiff=fx=>!!fx&&Object.keys(fx).some(k=>k!=="_note");
/* poprawka = tylko pola różne od wersji zbudowanej (+ opcjonalna notatka) */
function pruneFix(id,fx){const out={};
  EDIT_FIELDS.forEach(k=>{if(k in fx&&!same(fx[k],ORIG[id][k]))out[k]=deep(fx[k])});
  const note=String(fx._note||"").trim();if(note)out._note=note;
  return Object.keys(out).length?out:null}
function applyToTask(t){const fx=EDIT.drafts[t.id]||{};
  EDIT_FIELDS.forEach(k=>{if(k!=="stan")t[k]=deep(k in fx?fx[k]:ORIG[t.id][k])});   // stan działa dopiero po przebudowie strony
  t.kind=TYPE_LABEL[t.type]||t.type;t.search=""}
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
   +'<p class="einfo">Plik z eksportu służy do kopii zapasowej lub przeniesienia na inny komputer. Nie wrzucaj go do repozytorium, bo opisy zgłoszeń stałyby się publiczne.</p>'+aiHowTo()+"</div>"}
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
  if(EDIT.flt==="ai"&&!t.ai)return false;
  const q=EDIT.q.trim().toLowerCase();if(!q)return true;
  const hay=(t.id+" "+t.sheet+" "+formulaLabel(t)+" "+t.level+" zad. "+t.number+" "+searchOf(t)).toLowerCase();
  return q.split(/\s+/).every(w=>hay.includes(w)||hay.includes(plain(w)))}
function editorShell(){
  const opt=(a,cur)=>a.map(x=>'<option value="'+esc(x[0])+'"'+(x[0]===cur?" selected":"")+">"+esc(x[1])+"</option>").join("");
  const nn=String(EDIT_META.next_fix||1).padStart(2,"0");
  return '<div class="ehd"><b>Edytor zadań</b><span class="ecn" id="eCnt"></span><span class="esp"></span>'
   +'<label class="enn" title="Numer pliku – większy niż istniejące w fixes/, żeby nadpisywał wcześniejsze poprawki">fixes_<input type="text" id="eNN" value="'+nn+'" inputmode="numeric" maxlength="3">.json</label>'
   +'<button id="eRep">Zgłoszenia</button><button id="eAi">Statystyki AI</button><button class="pri" id="eExp">Eksportuj plik</button><button id="eCopy">Kopiuj JSON</button><button id="eClr">Wyczyść zmiany</button><button id="eClose">Zamknij (Esc)</button>'
   +'<span class="est" id="eSt" role="status"></span></div>'
   +'<div class="ebody"><aside class="eside"><input type="search" id="eSearch" placeholder="ID, treść, arkusz (np. maj 2024 rozszerzony 7)…" aria-label="Szukaj zadań do edycji">'
   +'<div class="erow"><select id="eFlt" aria-label="Filtr">'+opt(EDIT_FILTERS,EDIT.flt)+'</select><select id="eLvl" aria-label="Poziom">'+opt([["","oba poziomy"],["podstawowy","podstawowy"],["rozszerzony","rozszerzony"]],EDIT.lvl)+'</select></div>'
   +'<select id="eSort" aria-label="Sortowanie">'+opt(EDIT_SORTS,EDIT.sort)+"</select>"
   +'<div class="ecn" id="eNum"></div><div class="elist" id="eList"></div></aside>'
   +'<section class="emain" id="eMain"><div class="empty">Wybierz zadanie z listy.</div></section></div>'
   +'<datalist id="efSecL">'+SECTIONS.map(s=>'<option value="'+esc(s)+'">').join("")+'</datalist><datalist id="efTopL">'+topicsOf("").map(s=>'<option value="'+esc(s)+'">').join("")+"</datalist>"}
const EDIT_ALL=[...TASKS.filter(t=>!t.pryw),...AI_TASKS];   // eksport edytora trafia do publicznego repozytorium
function renderEList(){
  /* zgłoszenia per zadanie: liczba otwartych/wszystkich, najstarsza i najnowsza data (otwartych, a gdy brak – wszystkich) */
  const rep={};readReports().forEach(r=>{const x=rep[r.task]||(rep[r.task]={open:0,all:0,od:[],ad:[]});x.all++;x.ad.push(r.date);if(r.status!=="done"){x.open++;x.od.push(r.date)}});
  EDIT_ALL.forEach(t=>{const x=rep[t.id];if(!x){t._rep=null;return}const d=(x.od.length?x.od:x.ad).slice().sort();t._rep={open:x.open,all:x.all,first:d[0],last:d[d.length-1]}});
  const base=(a,b)=>a.level.localeCompare(b.level)||b.sheetKey-a.sheetKey||a.numKey-b.numKey;
  const rk=(t,k)=>t._rep&&(EDIT.flt==="repall"||t._rep.open)?t._rep[k]:null;
  const cmp=EDIT.sort==="repold"?(a,b)=>{const x=rk(a,"first"),y=rk(b,"first");return x&&y?String(x).localeCompare(String(y))||base(a,b):x?-1:y?1:base(a,b)}
    :EDIT.sort==="repnew"?(a,b)=>{const x=rk(a,"last"),y=rk(b,"last");return x&&y?String(y).localeCompare(String(x))||base(a,b):x?-1:y?1:base(a,b)}:base;
  const res=EDIT_ALL.filter(editMatch).sort(cmp),max=200;
  EDIT.list=res;
  $("eNum").textContent="Wyniki: "+res.length+(res.length>max?" (pokazano "+max+" – zawęź wyszukiwanie)":"");
  $("eList").innerHTML=res.slice(0,max).map(t=>{const tags=[];
    if(hasDiff(EDIT.drafts[t.id]))tags.push('<span class="etg ch">zmienione</span>');
    if(t._rep&&t._rep.open)tags.push('<span class="etg rp" title="Najstarsze otwarte zgłoszenie">zgłoszenia: '+t._rep.open+" · od "+esc(fmtDate(t._rep.first))+"</span>");
    else if(t._rep)tags.push('<span class="etg ok">zgłoszenia załatwione</span>');
    if((t.review&&t.review.length)||liveIssues(t).length)tags.push('<span class="etg">do sprawdzenia</span>');
    return '<button class="eit" data-eid="'+esc(t.id)+'"'+(t.id===EDIT.cur?' aria-current="true"':"")+'><span class="eid">'+esc(t.id)+"</span><b>"+esc(t.sheet)+(t.ai?"":" · zad. "+esc(t.number))+"</b>"+tags.join("")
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
  return '<div class="ef"><div class="einfo"><b>'+esc(t.id)+"</b><br>"+esc(t.sheet)+" · "+esc(t.level)+(t.ai?"":" · zad. "+esc(t.number)+" · strona PDF "+t.page)+"</div>"
   +(t.ai?'<div class="eai"><label for="efStan">Co zrobić z tym zadaniem?</label>'+sel("efStan",Object.keys(AI_STAN),fx.stan||ORIG[t.id].stan||"podobne",AI_STAN)+aiHowTo()+"</div>":"")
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
/* instrukcja dla właściciela; nie daje nikomu uprawnień – zmiana wchodzi dopiero po wgraniu plików do repozytorium */
function aiHowTo(){return'<details class="ehow"><summary>Jak dodać zadania AI do zwykłych zadań na stronie?</summary><ol>'
  +"<li>Przeczytaj treść, wynik i rozwiązanie. Jeśli trzeba, popraw je w formularzu.</li>"
  +"<li>W polu „Co zrobić z tym zadaniem?” wybierz „sprawdzone – dodaj do zwykłych zadań” albo „błędne – usuń ze strony”. Możesz tak ustawić wiele zadań naraz.</li>"
  +"<li>Kliknij <b>Eksportuj plik</b> i zapisz pobrany plik w folderze <code>fixes</code> projektu.</li>"
  +"<li>W folderze projektu uruchom po kolei:<pre>python clean_tasks.py\npython build_site.py\ngit add -u\ngit add fixes rozwiazania-*.js\ngit commit -m \"Zatwierdzone zadania AI\"\ngit push</pre></li>"
  +"<li>Po ok. minucie zadania są na stronie. W edytorze oznacz ich zgłoszenia jako załatwione.</li></ol>"
  +"<p>Zatwierdzone zadanie pojawia się na liście, w filtrach i w „Ucz się”, z informacją, że ułożyła je AI. Nie wchodzi do arkuszy.</p>"
  +"<p><b>Kto może to zrobić?</b> Tylko osoba z dostępem do repozytorium strony na GitHubie. Edytor może otworzyć każdy, ale jego zmiany zostają wyłącznie w jego przeglądarce.</p></details>"}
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
  v.stan=o.stan;if($("efStan")){const s=g("efStan");if(s!==(o.stan||"podobne"))v.stan=s}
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
function exportData(){const out={};EDIT_ALL.forEach(t=>{const fx=EDIT.drafts[t.id];if(hasDiff(fx))out[t.id]=fx});return out}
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
/* ---- Statystyki oceny AI (edytor → „Statystyki AI”) ----
   Dane wydaje tylko serwer po podaniu hasła (sekret ADMIN_KEY w Cloudflare). Kod tej strony jest publiczny, więc
   ukrycie przycisku niczego nie chroni. Hasło jest w sessionStorage do zamknięcia karty. Dni liczone są w UTC, jak limit. */
const ADM_KEY="cke_admin_v1";let admDays=30,admData=null;
function admOpen(){const m=$("eMain");
  if(!sess.get(ADM_KEY).k){admLogin("");return}
  m.innerHTML='<div class="adm"><div class="admh"><h3>Statystyki oceny AI</h3><select id="admD" aria-label="Zakres dni">'+[7,30,90].map(n=>'<option value="'+n+'"'+(n===admDays?" selected":"")+">ostatnie "+n+" dni</option>").join("")+'</select><button id="admRef">Odśwież</button><button id="admOut">Wyloguj</button></div><div id="admB" class="einfo">Wczytuję…</div></div>';
  $("admD").onchange=e=>{admDays=+e.target.value;admLoad()};admLoad()}
function admLogin(err){$("eMain").innerHTML='<form class="adm admf" id="admF"><h3>Statystyki oceny AI</h3><label for="admK">Hasło administratora</label><input type="password" id="admK" autocomplete="current-password" required><button class="pri">Zaloguj</button><p class="aimsg" role="alert">'+esc(err)+"</p></form>";
  $("admF").onsubmit=e=>{e.preventDefault();sess.set(ADM_KEY,{k:$("admK").value});admOpen()};$("admK").focus()}
async function admLoad(){const B=$("admB"),k=sess.get(ADM_KEY).k,n=admDays;if(!B||!k)return;B.style.opacity=.5;
  let r,d;try{r=await fetch(AI_URL+"/admin/statystyki?dni="+n,{headers:{Authorization:"Bearer "+encodeURIComponent(k)}});d=await r.json()}catch(e){r=null}
  if(!B.isConnected||n!==admDays)return;B.style.opacity="";
  if(r&&r.status===401){sess.set(ADM_KEY,{});admLogin(d.error);return}
  if(!r||!r.ok){B.textContent=d&&d.error||"Nie udało się połączyć z serwerem.";return}
  admData=d;admRender(B,d)}
/* pełna lista dni (dni bez ocen = 0) od pierwszego zapisanego dnia w zakresie */
function admFill(d){const by=new Map(d.dni.map(x=>[x.dzien,x])),out=[],end=Date.parse(d.dzis);let t=Math.max(end-(admDays-1)*864e5,Date.parse(d.dni[0].dzien));
  for(;t<=end;t+=864e5){const k=new Date(t).toISOString().slice(0,10);out.push(by.get(k)||{dzien:k,o:0,b:0,n:0,l:0})}return out}
const admNum=x=>Math.round(x||0).toLocaleString("pl-PL"),admDay=k=>k.slice(8)+"."+k.slice(5,7);
function admRender(B,d){const D=admFill(d),x=D[D.length-1],pct=Math.min(100,Math.round(100*d.zuzyte/(d.limit||1))),left=Math.max(0,d.limit-d.zuzyte),avg=x.o?x.n/x.o:90;
  const row=(a,b)=>'<tr><th scope="row">'+a+"</th><td>"+b+"</td></tr>",sum=k=>D.reduce((a,v)=>a+(v[k]||0),0);
  B.className="";B.innerHTML='<h4>Dzisiaj ('+admDay(d.dzis)+')</h4><div class="admm" role="img" aria-label="Wykorzystano '+pct+'% dziennej puli"><i style="width:'+pct+'%"></i></div>'
   +'<table class="admt">'+row("Wykorzystana pula","<b>"+pct+"%</b>"+(d.wyczerpana?" – wyczerpana":""))+row("Neurony",admNum(d.zuzyte)+" z "+admNum(d.limit))+row("Wykonane oceny",admNum(x.o))+row("Zostało ocen (szacunek)","ok. "+admNum(d.wyczerpana?0:Math.floor(left/avg)))
   +row("Nieudane oceny",admNum(x.b))+row("Odmowy – pusta pula",admNum(x.l))+row("Odnowienie puli",new Date(d.reset).toLocaleString("pl-PL",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}))+"</table>"
   +'<h4>Oceny AI według dnia</h4><p class="einfo">Razem w tym okresie: '+admNum(sum("o"))+'. Dzień zmienia się razem z pulą, o północy UTC.</p><div class="admc" id="admC"></div>'
   +'<details><summary>Tabela dni</summary><div class="admw"><table class="admt admd"><thead><tr><th>Dzień</th><th>Oceny</th><th>Neurony</th><th>% puli</th><th>Nieudane</th><th>Odmowy</th></tr></thead><tbody>'
   +D.slice().reverse().map(v=>"<tr><th scope=\"row\">"+esc(v.dzien)+"</th><td>"+admNum(v.o)+"</td><td>"+admNum(v.n)+"</td><td>"+Math.round(100*v.n/(d.limit||1))+"%</td><td>"+admNum(v.b)+"</td><td>"+admNum(v.l)+"</td></tr>").join("")+"</tbody></table></div></details>";
  admChart($("admC"),D,d.limit)}
/* słupki: liczba ocen na dzień; podpis tylko przy najwyższym i dzisiejszym, reszta w dymku i tabeli */
function admChart(el,D,limit){const W=Math.max(260,el.clientWidth||600),H=210,L=34,R=8,T=20,B=24,iw=W-L-R,ih=H-T-B,mx=Math.max(...D.map(v=>v.o)),raw=Math.max(4,mx)/4,p=10**Math.floor(Math.log10(raw)),st=Math.max(1,[1,2,5,10].find(q=>q*p>=raw)*p),top=st*Math.max(1,Math.ceil(Math.max(4,mx)/st));
  const Y=v=>T+ih*(1-v/top),sw=iw/D.length,bw=Math.max(1.5,Math.min(24,sw-2)),X0=i=>L+sw*i+(sw-bw)/2,best=D.findIndex(v=>v.o===mx),every=Math.ceil(D.length/Math.max(2,Math.floor(iw/52)));
  let s='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+" "+H+'" role="group" aria-label="Liczba ocen AI w kolejnych dniach">';
  for(let v=0;v<=top;v+=st)s+='<line class="tg" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text class="tl" x="'+(L-6)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+"</text>";
  D.forEach((v,i)=>{const x=X0(i),y=Y(v.o),h=T+ih-y,r=Math.min(4,bw/2,h),last=i===D.length-1;
    if(v.o)s+='<path class="admb" d="M'+x+","+(y+h)+"v"+-(h-r)+"q0,"+-r+" "+r+","+-r+"h"+(bw-2*r)+"q"+r+",0 "+r+","+r+"v"+(h-r)+'z"/>';
    if(v.o&&(i===best||last&&(sw>=22||i&&D[i-1].o<v.o&&best<i-2)))s+='<text class="tv" x="'+(x+bw/2)+'" y="'+(y-6)+'" text-anchor="middle">'+v.o+"</text>";
    if((D.length-1-i)%every===0)s+='<text class="tl" x="'+(last?Math.min(x+bw/2,W-R-16):Math.max(x+bw/2,L+10))+'" y="'+(H-6)+'" text-anchor="middle">'+admDay(v.dzien)+"</text>";
    s+='<rect class="admhit" data-i="'+i+'" tabindex="0" role="img" aria-label="'+esc(v.dzien)+": "+v.o+' ocen" x="'+(L+sw*i)+'" y="'+T+'" width="'+sw+'" height="'+ih+'"/>'});
  el.innerHTML=s+'</svg><div class="ttip" hidden></div>';const tip=el.querySelector(".ttip");
  const show=e=>{const t=e.target.closest(".admhit");if(!t){tip.hidden=true;return}const i=+t.dataset.i,v=D[i];
    tip.innerHTML="<b>"+admNum(v.o)+"</b> ocen<br>"+esc(v.dzien)+"<br>"+Math.round(100*v.n/(limit||1))+"% puli";tip.hidden=false;
    tip.style.left=Math.max(0,Math.min(X0(i)+bw/2-tip.offsetWidth/2,W-tip.offsetWidth))+"px";tip.style.top=Math.max(0,Y(v.o)-tip.offsetHeight-8)+"px"};
  el.onpointermove=el.onpointerdown=show;el.addEventListener("focusin",show);el.onpointerleave=()=>{tip.hidden=true};el.addEventListener("focusout",()=>{tip.hidden=true})}
addEventListener("resize",()=>{const c=$("admC");if(c&&admData)admChart(c,admFill(admData),admData.limit)});
function bindEditorShell(){
  $("eSearch").addEventListener("input",e=>{clearTimeout(EDIT.st);EDIT.st=setTimeout(()=>{EDIT.q=e.target.value;renderEList()},200)});
  $("eFlt").onchange=e=>{EDIT.flt=e.target.value;renderEList()};$("eSort").onchange=e=>{EDIT.sort=e.target.value;renderEList()};
  $("eAi").onclick=()=>{EDIT.cur=null;document.querySelectorAll("#eList .eit[aria-current]").forEach(b=>b.removeAttribute("aria-current"));admOpen()};
  $("eRep").onclick=()=>{EDIT.cur=null;$("eMain").innerHTML=reportsPanel();document.querySelectorAll("#eList .eit[aria-current]").forEach(b=>b.removeAttribute("aria-current"))};$("eLvl").onchange=e=>{EDIT.lvl=e.target.value;renderEList()};
  $("eList").addEventListener("click",e=>{const b=e.target.closest("[data-eid]");if(b)selectTask(b.dataset.eid)});
  $("eExp").onclick=exportFile;$("eCopy").onclick=exportCopy;$("eClr").onclick=clearDrafts;$("eClose").onclick=closeEditor;
  $("eMain").addEventListener("input",onFormInput);$("eMain").addEventListener("change",onFormInput);
  $("eMain").addEventListener("change",e=>{if(e.target.id!=="eRepFile"||!e.target.files[0])return;const f=e.target.files[0];e.target.value="";f.text().then(importReports).catch(()=>eStatus("Nie udało się odczytać pliku.","er"))});
  $("eMain").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.id==="admOut"){sess.set(ADM_KEY,{});admOpen();return}
    if(b.id==="admRef"){admLoad();return}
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
/* zgłoszenia wbudowane (do-oceny.json): dodawane raz – po usunięciu albo załatwieniu nie wracają */
const SEEDED_KEY="cke_reports_seeded_v1";
function seedReports(){try{const seen=new Set(JSON.parse(store.get(SEEDED_KEY)||"[]")),add=(EDIT_META.reports||[]).filter(r=>!seen.has(r.id)&&byId[r.task]);
  if(!add.length)return;addReports(add);add.forEach(r=>seen.add(r.id));store.set(SEEDED_KEY,JSON.stringify([...seen]))}catch(e){}}
function enableEdit(render){if(EDIT.on)return;EDIT.on=true;EDIT_ALL.forEach(t=>{const o={};EDIT_FIELDS.forEach(k=>o[k]=deep(t[k]));ORIG[t.id]=o});loadDrafts();seedReports();Object.keys(EDIT.drafts).forEach(id=>applyToTask(byId[id]));
  document.documentElement.classList.add("editing");updEditCount();if(render)applyFilters()}
function openEditor(id){if(byId[id]&&byId[id].pryw)return;if(solState!=="ok"){loadSolutions().then(ok=>ok?openEditor(id):alert("Nie udało się wczytać rozwiązań – edytor ich potrzebuje."));return}
  enableEdit(true);const ed=$("edt");
  if(!ed.dataset.ready){ed.innerHTML=editorShell();ed.dataset.ready=1;bindEditorShell()}
  ed.hidden=false;EDIT.open=true;document.body.style.overflow="hidden";
  if(id){EDIT.q=id;$("eSearch").value=id;EDIT.flt="";$("eFlt").value=""}
  renderEList();if(id)selectTask(id);else if(!EDIT.cur)$("eSearch").focus();updEditCount()}
function closeEditor(){$("edt").hidden=true;EDIT.open=false;if($("study").hidden)document.body.style.overflow="";updEditCount();
  /* odśwież karty zmienionych zadań widoczne na liście */
  document.querySelectorAll("#list .card").forEach(c=>{if(!EDIT.touched.has(c.dataset.id))return;redrawCard(c)});
  EDIT.touched.clear()}
function initEditor(){
  $("edFab").onclick=()=>openEditor();
  document.addEventListener("keydown",e=>{
    if(e.ctrlKey&&e.shiftKey&&!e.altKey&&(e.code==="KeyE"||String(e.key).toLowerCase()==="e")){e.preventDefault();EDIT.open?closeEditor():openEditor();return}
    if(e.key==="Escape"&&EDIT.open&&$("rpBg").hidden)closeEditor()});
  try{if(new URLSearchParams(location.search).get("edit")==="1")loadSolutions().then(ok=>{if(ok)enableEdit(true)})}catch(e){}}

/* =====================================================================
   9b. KONTAKT W STOPCE – adres nie występuje w HTML-u (ochrona przed botami zbierającymi e-maile):
       zapisany jako kody znaków (+3, od końca), składany dopiero po kliknięciu.
   ===================================================================== */
const MAIL_CODES=[112,114,102,49,111,108,100,112,106,67,53,58,51,110,124,117,115,100,115];
function bindMail(){const b=$("mailBtn");if(!b)return;b.onclick=()=>{const m=MAIL_CODES.slice().reverse().map(c=>String.fromCharCode(c-3)).join(""),a=document.createElement("a");
  a.href="mailto:"+m;a.textContent=m;b.replaceWith(a);a.focus()}}

/* okno „Prywatność”: otwiera je każdy przycisk z data-priv (stopka, opis, pola oceny AI, zgłoszenie, synchronizacja).
   Po dodaniu nowej usługi, do której coś jest wysyłane, uzupełnij tekst w src/template.html (#prBg). */
let privFrom=null;
function closePrivacy(){$("prBg").hidden=true;if(privFrom&&privFrom.isConnected)privFrom.focus({preventScroll:true});privFrom=null}
function bindPrivacy(){const bg=$("prBg");
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-priv]");if(!b)return;privFrom=b;privAi();bg.hidden=false;bg.firstElementChild.scrollTop=0;$("prClose").focus({preventScroll:true})});
  $("prClose").onclick=closePrivacy;bg.addEventListener("mousedown",e=>{if(e.target===bg)closePrivacy()});
  // faza przechwytywania: Esc zamyka tylko to okno, a nie także okno pod spodem
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!bg.hidden){e.stopImmediatePropagation();closePrivacy()}},true)}

/* =====================================================================
   9b2. SZYBKI START: przyciski „Ucz się” i „Rozwiąż arkusz” u góry strony, wspólne okno #goBg.
        Wybory w oknie nie zmieniają filtrów listy i są pamiętane w START_KEY do zamknięcia strony.
   ===================================================================== */
const GO_N=[5,10,20,30],DIFFS=Object.keys(DIFF_RANK);   // go.diff: zaznaczone trudności, puste = wszystkie
let goMode="",goFrom=null,go={level:"podstawowy",section:"",topic:"",diff:[],kind:ALL,n:10,undone:false,rand:false,core:true,nt:false,sheet:{},what:"cke",grid:true,card:false};
function loadGo(){const p=sess.get(START_KEY);
  if(p.level==="rozszerzony")go.level=p.level;if(SECTIONS.includes(p.section))go.section=p.section;if(go.section&&topicsOf(go.section).includes(p.topic))go.topic=p.topic;go.diff=DIFFS.filter(d=>[].concat(p.diff).includes(d));if(["zamknięte","otwarte","dowód"].includes(p.kind))go.kind=p.kind;if(GO_N.includes(p.n))go.n=p.n;
  if(p.core===false)go.core=false;go.rand=p.rand===true;go.nt=p.nt===true;if(PRN_WHAT.includes(p.what))go.what=p.what;if(p.grid===false)go.grid=false;go.card=p.card===true;
  if(p.sheet&&typeof p.sheet==="object")for(const lv of ["podstawowy","rozszerzony"]){const sh=SHEETS[p.sheet[lv]];if(sh&&sh.level===lv)go.sheet[lv]=sh.k}}
const goPool=()=>TASKS.filter(t=>t.level===go.level&&(!go.section||t.section===go.section)&&(!go.topic||t.topic===go.topic)&&(!go.diff.length||go.diff.includes(t.difficulty))&&(go.kind===ALL||t.kind===go.kind)&&(!go.undone||!isDone(t.id))&&(!go.core||!t.core||t.core.s!=="poza"));
function goRender(){const pr=goMode==="print",study=goMode==="study"||pr&&go.what==="set",pick=pr&&go.what==="pick",rnd=pr?go.what==="rand":go.rand,set=k=>v=>{go[k]=v;goRender()};
  $("goT").textContent=study?"Ucz się":"Rozwiąż arkusz";$("goS").hidden=!study;$("goX").hidden=study||pick;
  $("goZW").hidden=goMode!=="exam";$("goPW").hidden=$("goGW").hidden=$("goMW").hidden=!pr;$("goL").parentNode.hidden=pick;$("goR").parentNode.hidden=pr;renderPrints();
  if(pr){seg("goP",PRN_WHAT,go.what,set("what"),v=>PRN_NAME[v]+(v==="pick"&&pickList().length?" ("+pickList().length+")":""));$("goG").checked=go.grid;$("goK2").checked=go.card;$("goAlt").onclick=()=>{picks.clear();store.del(PICK_KEY);markPicks();updPrintBtn();goRender()}}
  else $("goAlt").onclick=()=>{renderHistory();closeGo()};
  seg("goL",["podstawowy","rozszerzony"],go.level,set("level"));
  if(study){
    const secs=SECTIONS.filter(s=>TASKS.some(t=>t.level===go.level&&t.section===s));if(!secs.includes(go.section))go.section="";
    const tops=go.section?topicsOf(go.section).filter(x=>TASKS.some(t=>t.level===go.level&&t.section===go.section&&t.topic===x)):[];if(!tops.includes(go.topic))go.topic="";
    $("goTW").hidden=!go.section;fillSelect($("goTop"),tops,"wszystkie tematy",go.topic);   // temat dopiero po wyborze działu
    seg("goD",[ALL,...DIFFS],go.diff.length?go.diff:ALL,v=>{   // można zaznaczyć kilka; komplet = wszystkie
      const a=v===ALL?[]:DIFFS.filter(d=>go.diff.includes(d)!==(d===v));set("diff")(a.length===DIFFS.length?[]:a)});
    seg("goK",[ALL,"zamknięte","otwarte","dowód"],go.kind,set("kind"));
    fillSelect($("goSec"),secs,"wszystkie działy",go.section);seg("goN",GO_N,go.n,set("n"));$("goU").checked=go.undone;$("goC").checked=go.core;
    const n=goPool().length;
    $("goI").textContent=n?"Do wyboru: "+n+" "+plural(n)+(n<go.n?(pr?" – wydrukują się wszystkie.":" – wszystkie trafią do nauki."):"."):"Brak zadań dla tych ustawień."+" Zmień trudność, typ albo temat"+(go.undone?" lub odznacz „tylko niezrobione”.":".");
    $("goGo").textContent="Rozpocznij naukę";$("goGo").disabled=!n;$("goAlt").hidden=true;
  }else if(pick){const n=pickList().length;
    $("goI").textContent=n?"Zaznaczone na liście: "+n+" "+plural(n)+". Wydrukują się w kolejności zaznaczania.":"Nie masz jeszcze wybranych zadań. Zamknij to okno i pod zadaniami na liście naciskaj „Do wydruku”.";
    $("goGo").disabled=!n;$("goAlt").textContent="Wyczyść wybór";$("goAlt").hidden=!n;
  }else{
    const goTime=go.nt?"bez limitu czasu":SET.min+" minut";$("goZ").checked=go.nt;
    const sel=$("goSh"),l=SHEET_LIST.filter(s=>s.level===go.level),f23=isF23;
    seg("goR",[false,true],go.rand,set("rand"),v=>v?"losowy":"prawdziwy CKE");$("goSW").hidden=rnd;
    if(!SHEETS[go.sheet[go.level]])go.sheet[go.level]=(l.find(f23)||l[0]).k;
    sel.innerHTML="";[["Formuła 2023",l.filter(f23)],["Formuła 2015 i starsza",l.filter(s=>!f23(s))]].forEach(([name,a])=>{if(!a.length)return;
      const g=document.createElement("optgroup");g.label=name;a.forEach(s=>{const o=document.createElement("option");o.value=s.k;o.textContent=s.sheet;g.appendChild(o)});sel.appendChild(g)});
    sel.value=go.sheet[go.level];
    const sh=SHEETS[sel.value],pts=sheetPts(sh),nh=loadHist().length;
    $("goI").textContent=rnd?"Zadania z różnych matur, ułożone jak w prawdziwym arkuszu formuły 2023: te same typy zadań, działy i punkty. "+(go.level==="podstawowy"?"Ok. 25 zamkniętych (25 pkt) i 10 otwartych (25 pkt), przemieszane":"Ok. 13 zadań, same otwarte")+" · 50 pkt"+(pr?"":" · "+goTime)+". Za każdym razem inny zestaw.":sh.items.size+" "+plural(sh.items.size)+" · "+pts+" pkt"+(pr?".":" · "+goTime+". "+(go.nt?"Możesz przerwać i wrócić później.":"Możesz zatrzymać czas i wrócić później."));
    $("goGo").textContent=go.rand?"Wylosuj i rozpocznij":"Rozpocznij arkusz";$("goGo").disabled=false;$("goAlt").textContent="Historia arkuszy"+(nh?" ("+nh+")":"");$("goAlt").hidden=pr}
  /* karta tylko do arkusza, w którym są zadania zamknięte (losowy rozszerzony ich nie ma) */
  $("goKW").hidden=!pr||study||pick||(rnd?go.level!=="podstawowy":![...SHEETS[go.sheet[go.level]].items.keys()].some(id=>isClosed(byId[id])));
  if(pr){$("goT").textContent="Drukuj zadania";$("goM").placeholder=go.what==="rand"?RAND_NAME:go.what==="set"?setName():prnName(keepOwn(newPrint()));$("goGo").textContent=rnd?"Wylosuj i drukuj":"Drukuj"}}
function openGo(mode,b){prnEd="";goMode=mode;goFrom=b;go.undone=mode==="study"&&SET.undone;
  if(mode!=="study"&&F.sheet){if(mode==="print")go.what="cke";go.level=SHEETS[F.sheet].level;go.sheet[go.level]=F.sheet;go.rand=false}   // arkusz wybrany w filtrze listy
  goRender();$("goBg").hidden=false;$("goBg").firstElementChild.scrollTop=0;$("goGo").focus({preventScroll:true})}
function closeGo(){$("goBg").hidden=true;sess.set(START_KEY,{level:go.level,section:go.section,topic:go.topic,diff:go.diff,kind:go.kind,n:go.n,core:go.core,rand:go.rand,nt:go.nt,sheet:go.sheet,what:go.what,grid:go.grid,card:go.card});if(goFrom&&$("study").hidden)goFrom.focus({preventScroll:true});goFrom=null}
function initStart(){loadGo();const bg=$("goBg");
  $("goStudy").onclick=e=>openGo("study",e.currentTarget);$("goExam").onclick=e=>openGo("exam",e.currentTarget);
  // przyciski w .seg są rysowane od nowa po wyborze – zwróć na nie fokus (klawiatura, czytnik ekranu)
  ["goL","goD","goK","goN","goR","goP"].forEach(id=>$(id).addEventListener("click",e=>{const p=id==="goD"?[...$(id).children].find(b=>b.textContent===e.target.textContent):$(id).querySelector('[aria-pressed="true"]');if(p)p.focus({preventScroll:true})}));
  $("goSec").onchange=e=>{go.section=e.target.value;go.topic="";goRender()};$("goTop").onchange=e=>{go.topic=e.target.value;goRender()};$("goSh").onchange=e=>{go.sheet[go.level]=e.target.value;goRender()};
  $("goU").onchange=e=>{go.undone=e.target.checked;goRender()};$("goC").onchange=e=>{go.core=e.target.checked;goRender()};$("goZ").onchange=e=>{go.nt=e.target.checked;goRender()};
  $("goGo").onclick=()=>{if(goMode==="print"){const p=keepOwn({...newPrint(),own:cleanName($("goM").value)});if(p.ids.length)doPrint(p);return}if(goMode==="study"){const p=goPool();if(!p.length)return;startStudy(shuffled(p).slice(0,go.n))}else if(!askExam(go.rand?go.level:go.sheet[go.level],go.rand,go.nt))return;closeGo()};
  $("goCancel").onclick=closeGo;bg.addEventListener("mousedown",e=>{if(e.target===bg)closeGo()});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!bg.hidden)closeGo()})}

/* =====================================================================
   9b4. USTAWIENIA (okno #seBg, przycisk „Ustawienia” u góry strony)
      - zapis w SET_KEY, każda zmiana działa od razu; przechodzi też przez synchronizację (klucz s:<nazwa>, wygrywa późniejsza zmiana), oprócz SET_LOCAL,
      - nowe ustawienie: wartość domyślna w SET_DEF + wiersz w SET_ROWS; lista dozwolonych wartości w SET_OPT (bez niej: tak / nie),
      - motyw i wielkość tekstu ustawia też krótki skrypt w <head> (src/template.html), żeby strona nie mignęła starym wyglądem.
   ===================================================================== */
const SET_ROWS=[["Zrobione i powtórka"],
  ["doneS","Dobrze rozwiązane w „Ucz się” oznaczaj jako zrobione"],
  ["doneX","Dobrze rozwiązane w arkuszu oznaczaj jako zrobione","Tylko zadania z kompletem punktów."],
  ["empty","Puste zadania z arkusza dodawaj do powtórki","Wyłącz, jeśli kończysz arkusze przed czasem."],
  ["Ucz się"],
  ["goal","Dzienny cel (liczba zadań)","Pasek u góry strony. Liczą się zadania rozwiązane i oznaczone jako zrobione."],
  ["undone","Domyślnie losuj tylko niezrobione zadania","W oknie „Ucz się” nadal można to zmienić."],
  ["near","Zaliczaj dobre przybliżenia („Prawie”)","Np. 0,33 zamiast 1/3. Po wyłączeniu takie zadanie trafia do powtórki."],
  ["sol","Pokazuj rozwiązanie od razu po sprawdzeniu"],
  ["pv","Pokazuj podgląd wpisywanego wyniku","„Odczytano: …” pod polem odpowiedzi."],
  ["Arkusz na czas"],
  ["min","Czas na arkusz","Dłuższy czas przyda się przy dostosowanych warunkach egzaminu. Działa od następnego arkusza."],
  ["clock","Pokazuj zegar","Wyłączony pojawi się na ostatnie 15 minut, czas nadal płynie. Arkusz bez limitu wybierzesz przy jego starcie."],
  ["ai","Po zakończeniu arkusza od razu oceniaj z AI","Tylko gdy zasady oceny AI są zaakceptowane. Po wyłączeniu zostaje przycisk „Oceń z AI”."],
  ["Wygląd"],
  ["cd","Licznik dni do matury"],
  ["app","Pokazuj ramkę „Aplikacja na telefon”"],
  ["theme","Motyw","Tylko na tym urządzeniu."],["font","Wielkość tekstu","Tylko na tym urządzeniu."]];
const SET_LAB={goal:{0:"brak",5:"5",10:"10",20:"20",30:"30"},cd:{pp:"podstawowa",pr:"rozszerzona",off:"ukryty"},min:{180:"3 h",210:"3,5 h",240:"4 h"},theme:{auto:"jak w systemie",light:"jasny",dark:"ciemny"},font:{100:"zwykła",112:"większa",125:"największa"}};
let setFrom=null,setMsg="";
const SET_LOCAL=["theme","font"];               // tylko na tym urządzeniu: nie są wysyłane ani przyjmowane z synchronizacji
const SET_T_KEY="cke_ustawienia_t_v1";         // localStorage: {ustawienie: chwila zmiany} – dla synchronizacji
function saveSet(k,v){saveSets({[k]:v});applyLook(k)}
/* kilka ustawień naraz; remote – przyszły z synchronizacji, więc nie wracają do kolejki */
function saveSets(o,remote){const ch=Object.keys(o).filter(k=>SET[k]!==o[k]),tm=readObj(SET_T_KEY)||{};ch.forEach(k=>{SET[k]=o[k];tm[k]=Date.now()});
  const ok=store.set(SET_KEY,JSON.stringify(SET));if(!ok)setMsg="Przeglądarka nie pozwala zapisać ustawień – znikną po zamknięciu strony.";
  if(ch.length){store.set(SET_T_KEY,JSON.stringify(tm));if(!remote)syncMark(...ch.filter(k=>!SET_LOCAL.includes(k)).map(k=>"s:"+k));if(ch.includes("goal"))dayAdd([])}return ok}
/* k – zmienione ustawienie (bez k: wszystko); licznik i cel rysowane tylko, gdy ich dotyczy */
function applyLook(k){const r=document.documentElement,f=SET.font===100?"":SET.font+"%";
  if(SET.theme==="auto")r.removeAttribute("data-theme");else r.setAttribute("data-theme",SET.theme);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m,i)=>{m.content=(SET.theme==="auto"?i:SET.theme==="dark")?"#171716":"#f6f5f1"});
  r.classList.toggle("noapp",!SET.app);if(!k||k==="cd")updCountdown();if(!k)updGoal();
  if(r.style.fontSize!==f){r.style.fontSize=f;refitMath()}}
/* dobrze rozwiązane dotąd, a nieoznaczone jako zrobione (ostatnia próba) */
const goodUndone=()=>TASKS.filter(t=>results[t.id]&&results[t.id].ok===1&&!isDone(t.id)).map(t=>t.id);
/* sekcje są zwijane, żeby okno nie było za długie na telefonie; otwarte zapamiętuje setOpen */
const setOpen=new Set(["Zrobione i powtórka"]);
const setSec=(name,body)=>'<details class="sed" data-sec="'+name+'"'+(setOpen.has(name)?" open":"")+"><summary>"+name+"</summary>"+body+"</details>";
function setRow([k,t,d]){d=d?"<small>"+d+"</small>":"";const n=k==="doneX"?goodUndone().length:0;
  return(SET_OPT[k]?'<div class="ser sec"><span id="seT-'+k+'">'+t+d+'</span><div class="seg" id="se-'+k+'" role="group" aria-labelledby="seT-'+k+'"></div></div>'
    :'<label class="ser"><span>'+t+d+'</span><input type="checkbox" role="switch" data-set="'+k+'"'+(SET[k]?" checked":"")+"></label>")
    +(n?'<div class="ser"><span>Masz '+n+" "+plural(n)+' rozwiązane dobrze, ale nieoznaczone.</span><button type="button" id="seOld">Oznacz teraz</button></div>':"")+(k==="goal"?badgeList():"")}
function renderSet(){const secs=[];SET_ROWS.forEach(r=>{if(r.length===1)secs.push([r[0],""]);else secs[secs.length-1][1]+=setRow(r)});
  secs.push(["Kopia zapasowa",'<p class="appn">Plik z całym postępem i ustawieniami, bez kodu synchronizacji. Wczytanie dodaje postęp do obecnego i zmienia ustawienia.</p><div class="btns bkb"><button type="button" class="pri" id="bkOut">Zapisz do pliku</button><button type="button" id="bkIn">Wczytaj z pliku</button></div>']);
  secs.push(["Czyszczenie danych",'<p class="appn">Tego nie da się cofnąć – najpierw możesz zapisać kopię.'+(syncState()?" Synchronizacja jest włączona, więc dane znikną też na innych urządzeniach.":"")+"</p>"
    +CLEAR.map(([k,t,cnt])=>{const n=cnt();return'<div class="ser"><span>'+t+"<small>"+(n?"Zapisane: "+n:"Nic do wyczyszczenia")+'</small></span><button type="button" data-clr="'+k+'"'+(n?"":" disabled")+">Wyczyść</button></div>"}).join("")]);
  $("seBody").innerHTML=secs.map(x=>setSec(...x)).join("");
  Object.keys(SET_OPT).forEach(k=>seg("se-"+k,SET_OPT[k],SET[k],v=>{setMsg="";saveSet(k,v);renderSet();$("se-"+k).querySelector('[aria-pressed="true"]').focus({preventScroll:true})},v=>SET_LAB[k][v]));
  $("seSt").textContent=setMsg;$("seDef").disabled=Object.keys(SET_DEF).every(k=>SET[k]===SET_DEF[k])}
/* czyszczenie: klucz, opis, ile jest, co zrobić. Każde trafia też do synchronizacji */
const CLEAR=[["done","Oznaczenia „Zrobione”",()=>done.size,()=>{const ids=[...done];done.clear();saveDone();syncMark(...ids.map(id=>"d:"+id));saveRemote()}],
  ["rev","Lista „do powtórki”",()=>reviewTasks().length,()=>{const ids=Object.keys(results).filter(inReview);ids.forEach(id=>{results[id].skip=1;results[id].u=Date.now()});saveResults();syncMark(...ids.map(id=>"r:"+id))}],
  ["res","Wyniki zadań i skuteczność (także „do powtórki”)",()=>Object.keys(results).length,()=>{const ids=Object.keys(results);results={};saveResults();syncMark(...ids.map(id=>"r:"+id))}],
  ["hist","Historia arkuszy",()=>rawHist().length,()=>{const k=rawHist().map(e=>"h:"+e.hid),x=loadExam();histWrite([]);syncMark(...k);if(x&&x.done)store.del(EXAM_KEY);updExamBtn()}],
  ["days","Dzienny cel: zadania i dni z rzędu",()=>Object.values(dayLoad().h).filter(x=>x[0]).length,dayClear]];
function clearClick(b){if(!b.dataset.arm){b.dataset.arm=1;b.textContent="Na pewno?";b.classList.add("dng");setTimeout(()=>{if(b.isConnected){delete b.dataset.arm;b.textContent="Wyczyść";b.classList.remove("dng")}},4000);return}
  const c=CLEAR.find(x=>x[0]===b.dataset.clr);c[3]();applyFilters();setMsg="Wyczyszczono: "+c[1]+".";renderSet();$("seClose").focus({preventScroll:true})}

/* DZIENNY CEL: {d: dzisiejsza data, ids: {id: 1 rozwiązane | 2 tylko oznaczone „Zrobione”}, h: {data: [liczba zadań, cel tego dnia]}}.
   Zadania są liczone także bez ustawionego celu. Dla synchronizacji (klucz g:<data>; łączenie opisuje mergeDay w ai-worker/src/sync.js):
   - p: {data: ids} – zadania z ostatnich DAY_P dni, żeby dni z dwóch urządzeń dało się zsumować także po północy,
   - c: {data: ile razy dzień wyczyszczono}; cofnięte „Zrobione” zostaje w ids jako 3, 5… (ponowne oznaczenie: 4, 6…). */
const DAY_KEY="cke_dni_v1",DAY_RE=/^\d{4}-\d\d-\d\d$/,DAY_P=14;
const dayIds=o=>syncMap(o,v=>Number.isInteger(v)&&v>0&&v<1e6?v:1),dayCnt=ids=>Object.values(ids).filter(v=>v===1||v%2===0).length;
const dayKeys=(o,n)=>Object.keys(o&&typeof o==="object"?o:{}).filter(k=>DAY_RE.test(k)).sort().slice(-n);
function dayClean(o){const r={d:"",ids:{},h:{},p:{},c:{}};if(!o||typeof o!=="object")return r;if(DAY_RE.test(o.d))r.d=o.d;
  r.ids=dayIds(o.ids);dayKeys(o.h,400).forEach(k=>{if(Array.isArray(o.h[k]))r.h[k]=[syncNum(o.h[k][0]),syncNum(o.h[k][1])]});
  dayKeys(o.p,DAY_P).forEach(k=>{r.p[k]=dayIds(o.p[k])});dayKeys(o.c,400).forEach(k=>{r.c[k]=Math.floor(syncNum(o.c[k]))});return r}
function dayLoad(){const o=dayClean(readObj(DAY_KEY)),t=dayISO(Date.now());
  if(o.d!==t){if(o.d&&Object.keys(o.ids).length)o.p[o.d]=o.ids;o.d=t;o.ids=o.p[t]||{};delete o.p[t]}return o}
function dayPut(o){const ok=store.set(DAY_KEY,JSON.stringify(o));updGoal();return ok}
function daySave(o){const a=JSON.stringify(o.h[o.d]),b=[dayCnt(o.ids),SET.goal];o.h[o.d]=b;dayPut(o);if(a!==JSON.stringify(b))syncMark("g:"+o.d)}
function dayAdd(ids,how=1){const o=dayLoad();let ch=false;ids.forEach(id=>{const v=o.ids[id]||0,n=how===1||v===1?1:v%2?v+1:v||2;if(n!==v){o.ids[id]=n;ch=true}});daySave(o);if(ch)syncMark("g:"+o.d)}
function dayDel(id){const o=dayLoad(),v=o.ids[id];if(v&&v%2===0){o.ids[id]=v+1;daySave(o)}}
/* wyczyszczenie: dni zostają puste z większym c, żeby stare zadania nie wróciły z innego urządzenia */
function dayClear(){const o=dayLoad(),k=Object.keys(o.h);k.forEach(d=>{o.c[d]=(o.c[d]||0)+1});o.h={};o.ids={};o.p={};dayPut(o);syncMark(...k.map(d=>"g:"+d))}
/* dzień do wysłania; n tylko wtedy, gdy nie wynika z listy zadań */
function dayItem(d){const o=dayLoad(),h=o.h[d]||[0,0],ids=d===o.d?o.ids:o.p[d]||{};return{n:d!==o.d&&h[0]>dayCnt(ids)?h[0]:0,g:h[1],c:o.c[d]||0,ids}}
/* dołącza do o dzień z innego urządzenia albo z kopii */
function dayMerge(o,d,v){if(!DAY_RE.test(d)||!v||typeof v!=="object")return;const c=Math.floor(syncNum(v.c)),lc=o.c[d]||0,now=d===o.d;if(c<lc)return;
  if(c>lc){o.c[d]=c;delete o.h[d];delete o.p[d];if(now)o.ids={}}
  const own=now?o.ids:o.p[d],ids={...own},h=o.h[d]||[0,0],add=dayIds(v.ids);Object.keys(add).forEach(id=>{const a=ids[id]||0,b=add[id];ids[id]=a===1||b===1?1:Math.max(a,b)});
  const n=dayCnt(ids),g=syncNum(v.g)||h[1];if(now)o.ids=ids;else if(Object.keys(ids).length)o.p[d]=ids;
  if(now)o.h[d]=[n,SET.goal||g];else if(n||syncNum(v.n)||h[0]||g)o.h[d]=[Math.max(n,syncNum(v.n),own?0:h[0]),g]}
/* dni z rzędu z wykonanym celem; dzisiejszy, jeszcze niewykonany, niczego nie przerywa */
function dayStreak(o){const met=k=>{const x=o.h[k];return!!x&&x[1]>0&&x[0]>=x[1]},[y,m,d]=o.d.split("-").map(Number);let n=met(o.d)?1:0;
  for(let i=1;met(dayISO(new Date(y,m-1,d-i,12)));i++)n++;return n}
/* najdłuższa seria w zapisanej historii (ostatnie 400 dni z zadaniami) */
function dayBest(o){let best=0,n=0,next="";Object.keys(o.h).sort().forEach(k=>{const x=o.h[k];if(!(x[1]>0&&x[0]>=x[1]))return;
  n=k===next?n+1:1;best=Math.max(best,n);const[y,m,d]=k.split("-").map(Number);next=dayISO(new Date(y,m-1,d+1,12))});return best}
/* plakietki za serię: [dni, nazwa]; kolory w .bdg (src/styles.css). Zdobyte wynikają z rekordu, więc nic więcej nie jest zapisywane */
const BADGES=[[3,"Dobry początek"],[7,"Cały tydzień"],[14,"Dwa tygodnie"],[30,"Cały miesiąc"],[60,"Żelazna regularność"],[100,"Setka"]];
const dniZ=n=>n+" "+(n===1?"dzień":"dni"),badgeFor=s=>BADGES.filter(b=>s>=b[0]).pop();
/* [seria (to ona dostaje kolor plakietki), dopisek o rekordzie] */
function streakText(s,r){
  return s?[dniZ(s)+" z rzędu",r>s?" · rekord: "+r:s>1?" · rekord":""]:["",r?"Rekord: "+dniZ(r)+" z rzędu":""]}
/* gratulacje tylko w dniu zdobycia */
function badgeNote(o,s){const x=o.h[o.d],b=badgeFor(s);return b&&b[0]===s&&x&&x[1]>0&&x[0]>=x[1]?"Plakietka „"+b[1]+"” zdobyta!":""}
function badgeList(){const r=dayBest(dayLoad()),n=BADGES.filter(b=>r>=b[0]).length;if(!SET.goal&&!n)return"";
  return'<div class="bdl"><small>Plakietki: '+n+" z "+BADGES.length+(r?"<span> · rekord: "+dniZ(r)+" z rzędu</span>":"")+"</small>"+BADGES.map(([d,t])=>'<span class="bdg'+(r>=d?" b"+d+'">✓ ':'">')+dniZ(d)+"<i> · </i><span>"+t+"</span></span>").join("")+"</div>"}
function goalText(o=dayLoad()){const n=dayCnt(o.ids);return n>=SET.goal?"Cel na dziś zrobiony: "+n+" "+plural(n):"Dzisiaj: "+n+" z "+SET.goal+" zadań"}
function updGoal(){const el=$("gl");el.hidden=!SET.goal;if(!SET.goal)return;const o=dayLoad(),n=dayCnt(o.ids),s=dayStreak(o),put=(id,t)=>{const e=$(id);if(e.textContent!==t)e.textContent=t};
  el.classList.toggle("ok",n>=SET.goal);const gt=goalText(o);if($("glT").textContent!==gt)$("glT").innerHTML=gt.replace(/ na dziś| zada\S*$/g,"<span>$&</span>");   /* <span> – słowa ukrywane na telefonie */
  const[st,re]=streakText(s,dayBest(o)),b=badgeFor(s),c=$("glC"),bn=badgeNote(o,s);put("glC",st);put("glR",re);put("glN",bn);el.classList.toggle("new",!!bn);   /* .new – na telefonie „Nowa plakietka” w tym samym wierszu */
  c.className=b?"bdg b"+b[0]:"";c.title=b?"Plakietka: "+b[1]:"";el.classList.toggle("g100",!!b&&b[0]===100);$("glB").style.width=Math.min(100,100*n/SET.goal)+"%"}

/* KOPIA ZAPASOWA: plik JSON. Wczytanie dodaje postęp (nic nie kasuje): z dwóch wersji tego samego wyniku, arkusza lub wydruku zostaje nowsza.
   Plik mógł przygotować ktoś obcy, więc wszystko przechodzi przez syncClean* (syncApply). Bez kodu synchronizacji, zgody na AI i zadań prywatnych. */
const BK_TYPE="matura-kopia";
function backupMake(){const x=loadExam();let ex=null;if(x&&!x.done){ex=x;if(!x.nt&&!x.paused)x.paused=x.away||Date.now();delete x.away}   // rozpoczęty arkusz: czas stoi od chwili zapisu
  return{typ:BK_TYPE,wersja:1,data:Date.now(),zrobione:[...done],wyniki:results,historia:rawHist(),arkusz:ex,wydruki:loadPrints(),dni:dayLoad(),ustawienia:SET}}
async function backupSave(){const name="matura-kopia-"+dayISO(Date.now())+".json",txt=JSON.stringify(backupMake()),f=new File([txt],name,{type:"application/json"});
  if(isIOS&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return"Kopia jest gotowa."}catch(e){if(e&&e.name==="AbortError")return""}}   // iPhone: „Zachowaj w Plikach”
  const a=document.createElement("a");a.href=URL.createObjectURL(f);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);return"Zapisano plik "+name+"."}
function backupLoad(txt){let b;try{b=JSON.parse(txt)}catch(e){}if(!b||b.typ!==BK_TYPE)return"To nie jest plik z kopią postępu. Nic nie zmieniono.";
  const arr=x=>Array.isArray(x)?x.filter(e=>e&&typeof e==="object"):[],it=[],when=r=>Math.max(syncNum(r.t),syncNum(r.u));
  const nd=new Set((Array.isArray(b.zrobione)?b.zrobione:[]).filter(id=>syncId(id)&&!done.has(id)));nd.forEach(id=>it.push({k:"d:"+id,v:1}));
  const nr=Object.entries(b.wyniki&&typeof b.wyniki==="object"?b.wyniki:{}).filter(([id,r])=>syncId(id)&&r&&typeof r==="object"&&syncNum(r.t)&&(!results[id]||when(r)>when(results[id])));nr.forEach(([id,r])=>it.push({k:"r:"+id,v:r}));
  const loc=new Map(rawHist().map(e=>[e.hid,e])),nh=arr(b.historia).filter(e=>/^\d{10,16}$/.test(String(e.hid))&&typeof e.hid==="number"&&typeof e.k==="string"&&(!loc.has(e.hid)||syncNum(e.mt)>(loc.get(e.hid).mt||0)));nh.forEach(e=>it.push({k:"h:"+e.hid,v:e}));
  const pl=new Map(loadPrints().map(p=>[p.id,p])),np=arr(b.wydruki).filter(p=>syncCleanPrint(p.id,p)&&(!pl.has(p.id)||syncNum(p.mt)>(pl.get(p.id).mt||0)));np.forEach(p=>it.push({k:"p:"+p.id,v:p}));
  let ok=syncApply(it,true);syncMark(...it.map(x=>x.k));
  const o=dayLoad(),c=dayClean(b.dni),dk=[];if(c.d)c.p[c.d]=c.ids;
  Object.keys(c.h).forEach(k=>{const h=o.h[k]||[0,0],x=c.h[k],was=JSON.stringify([o.h[k],o.ids,o.p[k]]);dayMerge(o,k,{n:Math.max(x[0],h[0]),g:x[0]>h[0]?x[1]:h[1]||x[1],c:o.c[k],ids:c.p[k]});if(was!==JSON.stringify([o.h[k],o.ids,o.p[k]]))dk.push("g:"+k)});
  ok=dayPut(o)&&ok;syncMark(...dk);if(b.ustawienia&&typeof b.ustawienia==="object")saveSets(readSet(JSON.stringify(b.ustawienia)));
  daySave(dayLoad());applyLook();
  const a=b.arkusz;let ex=false;if(a&&typeof a==="object"&&!a.done&&!loadExam()){const x=syncCleanExam(a);["end","hid","timeUp"].forEach(k=>delete x[k]);x.done=false;x.i=Math.max(0,Math.floor(syncNum(a.i)));
    if(!x.nt)x.paused=Math.max(x.start,syncNum(a.paused));if(x.nt||x.dur>0&&x.start>0){ok=store.set(EXAM_KEY,JSON.stringify(x))&&ok;ex=!!loadExam();if(!ex)store.del(EXAM_KEY)}}
  updExamBtn();applyFilters();
  if(!ok)return"Nie udało się zapisać wszystkiego – w przeglądarce brakuje miejsca albo blokuje ona zapis.";
  const l=[[nd.size,"zrobione"],[nr.length,"wyniki zadań"],[nh.length,"arkusze"],[np.length,"wydruki"]].filter(x=>x[0]).map(x=>x[1]+": "+x[0]);if(ex)l.push("rozpoczęty arkusz");
  return"Wczytano kopię"+(syncNum(b.data)?" z "+fmtDate(b.data):"")+". "+(l.length?"Dodano – "+l.join(", ")+".":"Cały postęp z pliku już tu był.")}
function closeSet(){$("seBg").hidden=true;setMsg="";if(setFrom)setFrom.focus({preventScroll:true});setFrom=null}
function initSet(){const bg=$("seBg");applyLook();
  $("goSet").onclick=e=>{setFrom=e.currentTarget;renderSet();bg.hidden=false;bg.firstElementChild.scrollTop=0;$("seClose").focus({preventScroll:true})};
  $("seBody").addEventListener("change",e=>{const k=e.target.dataset.set;if(!k)return;setMsg="";saveSet(k,e.target.checked);$("seSt").textContent=setMsg;$("seDef").disabled=Object.keys(SET_DEF).every(x=>SET[x]===SET_DEF[x])});
  $("seBody").addEventListener("toggle",e=>{const d=e.target;if(d.dataset.sec)setOpen[d.open?"add":"delete"](d.dataset.sec)},true);
  $("bkF").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;setMsg=f.size>3e7?"Ten plik jest za duży na kopię postępu.":backupLoad(await f.text());renderSet()};
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)updGoal()});
  $("seBody").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
    if(b.dataset.clr){clearClick(b);return}if(b.id==="bkIn"){$("bkF").click();return}if(b.id==="bkOut"){setMsg=await backupSave();$("seSt").textContent=setMsg;return}
    if(b.id!=="seOld")return;const n=markDone(goodUndone());setMsg="Oznaczono jako zrobione: "+n+".";renderSet();$("seClose").focus({preventScroll:true})});
  $("seDef").onclick=()=>{setMsg="Przywrócono ustawienia domyślne.";saveSets(SET_DEF);applyLook();renderSet();$("seClose").focus({preventScroll:true})};
  $("seClose").onclick=closeSet;bg.addEventListener("mousedown",e=>{if(e.target===bg)closeSet()});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!bg.hidden&&$("syBg").hidden)closeSet()});
  window.addEventListener("storage",e=>{if(e.key===SET_KEY){Object.assign(SET,readSet(e.newValue));applyLook();if(!bg.hidden)renderSet()}if(e.key===DAY_KEY)updGoal()})}

/* =====================================================================
   9b3. DRUKOWANIE (tryb „print” okna #goBg)
      - co: arkusz CKE, losowy arkusz, zestaw zadań (filtry jak w „Ucz się”) albo zadania zaznaczone na liście przyciskiem „Do wydruku”,
      - miejsce na obliczenia: kratka 5 mm pod każdym zadaniem; strony układa printPages (zadanie od 3 pkt ma całą stronę,
        a wolne miejsce na stronie powiększa kratki). Bez kratki zadania są jedno pod drugim,
      - każdy wydruk ma numer (jest też na kartce) i trafia do „Twoje wydruki”; „Rozwiązania” pokazuje na liście tylko jego zadania (F.pr).
   ===================================================================== */
const PRN_KEY="cke_prints_v1",PICK_KEY="cke_print_pick_v1",PRN_MAX=30,PG_W=180,PG_H=256;   // PG_*: miejsce na stronie A4 w mm (marginesy w @page)
const PRN_WHAT=["cke","rand","set","pick"],PRN_NAME={cke:"arkusz CKE",rand:"losowy arkusz",set:"zestaw zadań",pick:"wybrane"};
let picks=new Set(),prnBusy=false;
/* odczyt zapamiętany, dopóki zapis się nie zmieni (okno drukowania pyta o listę kilka razy przy każdym kliknięciu); wpisów nie zmieniaj w miejscu */
let prnRaw=null,prnMem=[];
/* wydruk rozpoznajemy po liście zadań (skrót cyrb53): numer z kartki może się powtórzyć, gdy drukowano na dwóch urządzeniach */
function prnHash(ids){let a=0xdeadbeef,b=0x41c6ce57;for(const ch of ids.join()){const c=ch.charCodeAt(0);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
  a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36).padStart(4,"0")}
/* zapis listy: najnowsze PRN_MAX wydruków; które wypadły, znikają też z synchronizacji */
function putPrints(a){a=a.slice().sort((x,y)=>y.t-x.t);const out=a.slice(PRN_MAX),ok=store.set(PRN_KEY,JSON.stringify(a.slice(0,PRN_MAX)));if(ok&&out.length)syncMark(...out.map(p=>"p:"+p.id));return ok}
function loadPrints(){const raw=store.get(PRN_KEY)||"[]";if(raw===prnRaw)return prnMem;prnRaw=raw;
  try{const a=JSON.parse(raw);prnMem=Array.isArray(a)?a.filter(p=>p&&p.nr&&Array.isArray(p.ids)&&p.ids.some(id=>byId[id])).map(p=>({...p,id:prnHash(p.ids)})):[]}catch(e){prnMem=[]}return prnMem}
const pickList=()=>[...picks].filter(id=>byId[id]);
function updPrintBtn(){const n=pickList().length;$("goPrn").textContent="Drukuj zadania"+(n?" (wybrane: "+n+")":"")}
function togglePick(b){const id=b.dataset.pick,on=!picks.has(id);if(on)picks.add(id);else picks.delete(id);store.set(PICK_KEY,JSON.stringify([...picks]));markPicks();updPrintBtn()}
const pickHTML=t=>'<button class="lnk" data-pick="'+esc(t.id)+'" aria-pressed="'+picks.has(t.id)+'">'+(picks.has(t.id)?"✓ Do wydruku":"Do wydruku")+"</button>";
function markPicks(){document.querySelectorAll("[data-pick]").forEach(b=>{const on=picks.has(b.dataset.pick);b.setAttribute("aria-pressed",on);b.textContent=on?"✓ Do wydruku":"Do wydruku"})}
/* numery zadań na wydruku: w arkuszu jak w arkuszu, w zestawie 1, 2, 3… */
function printNums(p){const sh=p.k&&sheetOf({k:p.k,ids:p.ids}),m=new Map();p.ids.forEach((id,i)=>{const it=sh&&sh.items.get(id);m.set(id,it?it.number:String(i+1))});return m}
const setName=()=>go.topic||go.section||"Zestaw zadań";
function newPrint(){const lv=go.level,w=go.what;let ids,name,k="";
  if(w==="cke"){const sh=SHEETS[go.sheet[lv]];k=sh.k;name=sh.sheet;ids=[...sh.items.entries()].sort((a,b)=>a[1].numKey-b[1].numKey).map(x=>x[0])}
  else if(w==="rand"){k=randKey(lv);name=RAND_NAME;ids=randomSheet(lv)}
  else if(w==="set"){name=setName();ids=shuffled(goPool()).slice(0,go.n).map(t=>t.id)}
  else{name="Wybrane zadania";ids=pickList()}
  return{ids,name,k,level:w==="pick"?"":lv,grid:go.grid,card:go.card}}
/* nazwa: p.name jest automatyczna, p.own wpisuje użytkownik (w oknie przed wydrukiem albo „Zmień nazwę” na liście); puste = automatyczna */
const cleanName=s=>String(s||"").replace(/\s+/g," ").trim().slice(0,60),prnName=p=>cleanName(p.own)||p.name;
function keepOwn(p){if(!p.own){const o=loadPrints().find(x=>x.ids.join()===p.ids.join());if(o&&o.own)p.own=o.own}return p}
/* nazwa nad listą, gdy właśnie pokazane są rozwiązania tego wydruku */
function prnShown(){const p=F.pr&&loadPrints().find(x=>x.id===F.pr.id);if(p){F.pr.name=prnName(p);F.pr.nr=p.nr;oneText()}}
/* zmiana nazwy w wierszu listy (nie prompt(): przeglądarki wbudowane w aplikacje, np. Messengera, potrafią go blokować) */
let prnEd="";                                  // id wydruku, którego nazwa jest edytowana
function editPrint(id){prnEd=id;const i=$("prnIn");if(i)i.remove();renderPrints();const n=$("prnIn");if(n){n.focus();n.select()}}
function endEdit(save){const id=prnEd,i=$("prnIn"),p=loadPrints().find(x=>x.id===id);if(!id)return;
  if(save&&i&&p){const n=cleanName(i.value),own=n===p.name?"":n;putPrints(loadPrints().map(x=>x.id===id?{...x,own,mt:Date.now()}:x));syncMark("p:"+id);prnShown()}
  prnEd="";goRender();const b=$("goPLl").querySelector('[data-prn="'+id+'"]');if(b)b.focus({preventScroll:true})}
/* te same zadania drukowane jeszcze raz zachowują numer i własną nazwę */
function savePrint(p){const a=loadPrints(),key=p.ids.join(),old=a.find(x=>x.ids.join()===key);
  const r={...p,nr:old?old.nr:Math.max(0,...a.map(x=>x.nr))+1,t:Date.now(),id:prnHash(p.ids)};putPrints([r,...a.filter(x=>x!==old)]);syncMark("p:"+r.id);return r}
let prnFmt=null;const prnDate=t=>(prnFmt||(prnFmt=new Intl.DateTimeFormat("pl-PL",{day:"numeric",month:"long",year:"numeric"}))).format(t);
function renderPrints(){const a=loadPrints(),typed=$("prnIn")&&$("prnIn").value;$("goPL").hidden=goMode!=="print"||!a.length;$("goPLs").textContent="Twoje wydruki ("+a.length+")";
  if($("goPL").hidden||!$("goPL").open){$("goPLl").textContent="";return}   // zwinięta lista nie istnieje w DOM; powstaje po rozwinięciu
  $("goPLl").innerHTML=a.map(p=>p.id===prnEd?'<div class="prw1 pre"><label for="prnIn">Nazwa wydruku nr '+p.nr+'</label><input type="text" id="prnIn" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="'+esc(p.name)+'" value="'+esc(typed==null?prnName(p):typed)+'"><div class="btns"><button type="button" class="pri" data-pre="1">Zapisz</button><button type="button" data-pre="0">Anuluj</button></div></div>':'<div class="prw1"><div><b>Nr '+p.nr+" · "+esc(prnName(p))+"</b><span>"+(p.own?esc(p.name)+" · ":"")+(p.level?esc(p.level)+" · ":"")+p.ids.length+" "+plural(p.ids.length)+" · "+prnDate(p.t)+'</span> <button type="button" class="lnk" data-prn="'+p.id+'" aria-label="Zmień nazwę wydruku nr '+p.nr+'"><span>Zmień nazwę</span><i aria-hidden="true">✎</i></button></div><div class="btns"><button type="button" class="pri" data-prs="'+p.id+'">Rozwiązania</button><button type="button" data-prp="'+p.id+'">Drukuj</button><button type="button" data-prx="'+p.id+'" aria-label="Usuń wydruk nr '+p.nr+' z listy">✕</button></div></div>').join("")}
/* rozwiązania wydruku: zwykła lista, tylko zadania z wydruku, w tej samej kolejności i z numerami z kartki */
function showPrint(p){F={...DEFAULT_FILTERS,pr:{id:p.id,nr:p.nr,name:prnName(p),ord:new Map(p.ids.map((id,i)=>[id,i])),num:printNums(p)}};clearHash();applyFilters();$("oneBar").scrollIntoView({block:"start"})}
function printsClick(e){const b=e.target.closest("button");if(!b)return;const d=b.dataset;if(d.pre){endEdit(d.pre==="1");return}const id=d.prs||d.prp||d.prx||d.prn,p=loadPrints().find(x=>x.id===id);if(!p)return;
  if(d.prs){goFrom=null;closeGo();showPrint(p)}
  else if(d.prn)editPrint(id);
  else if(d.prp)doPrint({...p,grid:go.grid,card:go.card});
  else if(confirm("Usunąć wydruk nr "+p.nr+" („"+prnName(p)+"”) z listy?")){putPrints(loadPrints().filter(x=>x.id!==id));syncMark("p:"+id);renderPrints()}}

/* kratka jako rysunek wektorowy: tło CSS przeglądarki domyślnie pomijają na wydruku */
function gridSVG(h){let d="";for(let x=0;x<=PG_W;x+=5)d+="M"+x+" 0V"+h;for(let y=0;y<=h;y+=5)d+="M0 "+y+"H"+PG_W;
  return'<svg class="pgr" viewBox="-.2 -.2 '+(PG_W+.4)+" "+(h+.4)+'" style="width:'+PG_W+"mm;height:"+h+'mm" aria-hidden="true"><path d="'+d+'" fill="none" stroke="#a9a9a9" stroke-width=".18"/></svg>'}
/* karta odpowiedzi na końcu arkusza: kratki A–D i P/F w zadaniach zamkniętych, w otwartych punkty do zaznaczenia przy sprawdzaniu */
const isClosed=t=>t.type==="abcd"||t.type==="pf";
function answerCard(ts,num,title){const box=l=>l.map(x=>"<i>"+x+"</i>").join(""),row=(n,b)=>'<div class="akr"><b>'+esc(n)+"</b>"+b+"</div>",cl=ts.filter(isClosed),op=ts.filter(t=>!isClosed(t));
  return'<div class="prk"><div class="akt"><b>Karta odpowiedzi</b><span>'+esc(title)+"</span></div><p>Zamaluj kratkę z wybraną odpowiedzią. Jeśli się pomylisz, otocz błędne zaznaczenie kółkiem i zamaluj właściwą kratkę.</p>"
    +'<h4>Zadania zamknięte</h4><div class="akc">'+cl.map(t=>t.type==="abcd"?row(num.get(t.id),box(["A","B","C","D"])):'<div class="akg">'+String(t.answer||"").split(",").map((x,i)=>row(num.get(t.id)+" ("+(i+1)+")",box(["P","F"]))).join("")+"</div>").join("")+"</div>"
    +(op.length?'<h4>Zadania otwarte – punkty (zaznacz przy sprawdzaniu)</h4><div class="akc ako">'+op.map(t=>row(num.get(t.id),box(Array.from({length:t.points+1},(x,i)=>i)))).join("")+"</div>":"")+"</div>"}
const mmOf=el=>el.getBoundingClientRect().height*25.4/96;
/* podział na strony: minimalna kratka według punktów, potem wolne miejsce strony dzielone między jej kratki */
function printPages(root,ts){const head=root.querySelector(".prh"),gap=5,pages=[];let cur=null;
  const add=()=>{cur={els:[],used:0};pages.push(cur)};add();cur.used=mmOf(head)+gap;
  [...root.querySelectorAll(".pt")].forEach((el,i)=>{const t=ts[i],q=mmOf(el),big=t.points>=3,min=big?150:t.points===2?70:30,left=PG_H-cur.used-q-gap;
    if(cur.els.length&&left<min){add()}
    const room=PG_H-cur.used-q-gap;
    if(room<Math.min(min,40)){cur.els.push({el,g:0});cur.used=PG_H;add();cur.els.push({el:null,g:big?PG_H-gap:min});cur.used+=(big?PG_H-gap:min)+gap;return}   // bardzo długa treść: kratka na następnej stronie
    const g=Math.min(min,room);cur.els.push({el,g});cur.used+=q+g+gap});
  pages.forEach((p,n)=>{const gs=p.els.filter(x=>x.g),last=n===pages.length-1;let free=Math.max(0,PG_H-p.used)/(gs.length||1);
    if(last&&!gs.some(x=>x.g>=100))free=Math.min(free,40);
    const d=document.createElement("div");d.className="pg";if(!n)d.appendChild(head);
    p.els.forEach(x=>{const w=x.el||document.createElement("div");if(x.g)w.insertAdjacentHTML("beforeend",gridSVG(Math.floor((x.g+free)/5)*5));d.appendChild(w)});root.appendChild(d)})}
function prnClean(){const r=$("prn");if(!r)return;clearMath(r);r.remove();document.documentElement.classList.remove("prn-on");if(prnTitle){document.title=prnTitle;prnTitle=""}}
let prnTitle="";
async function doPrint(p){if(prnBusy)return;prnBusy=true;const st=$("goI"),btn=$("goGo"),old=st.textContent;btn.disabled=true;st.textContent="Przygotowuję wydruk…";
  try{
    for(let i=0;i<40&&!(window.MathJax&&MathJax.typesetPromise);i++)await new Promise(r=>setTimeout(r,250));
    if(!(window.MathJax&&MathJax.typesetPromise))throw new Error("Nie udało się wczytać wzorów. Sprawdź internet i spróbuj ponownie.");
    prnClean();const ts=p.ids.map(id=>byId[id]).filter(Boolean),num=printNums(p),nr=loadPrints().find(x=>x.ids.join()===p.ids.join()),
      no=nr?nr.nr:Math.max(0,...loadPrints().map(x=>x.nr))+1,pts=ts.reduce((a,t)=>a+t.points,0),real=!!p.k&&!isRand(p);
    const r=document.createElement("div");r.id="prn";r.setAttribute("aria-hidden","true");
    r.innerHTML='<div class="prh"><div><b>'+esc(prnName(p))+"</b><span>Matematyka"+(p.own?" · "+esc(p.name):"")+(p.level?" · poziom "+esc(p.level):"")+" · "+ts.length+" "+plural(ts.length)+" · "+pts+' pkt</span></div><div><b>Wydruk nr '+no+"</b><span>Rozwiązania: "+esc(location.host||"strona")+" → Drukuj zadania → Twoje wydruki</span></div></div>"
      +ts.map(t=>'<div class="pt"><div class="ptn"><b>Zadanie '+esc(num.get(t.id))+".</b> (0–"+t.points+")"+(real||t.ai?"":'<span>'+esc(t.sheet)+", zad. "+esc(t.number)+(p.level?"":", "+(t.level==="podstawowy"?"podst.":"rozsz."))+"</span>")+"</div>"+questionHTML(t,"data-none")+"</div>").join("");
    r.querySelectorAll("img").forEach(i=>{i.loading="eager";i.removeAttribute("tabindex");i.removeAttribute("title")});
    document.body.appendChild(r);typeset(r);await mjQueue;
    await Promise.all([...r.querySelectorAll("img")].map(async i=>{for(let k=0;k<2&&!i.naturalWidth;k++){if(k)i.src=i.src;await Promise.race([i.decode().catch(()=>{}),new Promise(ok=>setTimeout(ok,10000))])}}));
    if([...r.querySelectorAll("img")].some(i=>!i.naturalWidth)&&!confirm("Nie wszystkie rysunki się wczytały (brak internetu?). Drukować mimo to?")){prnClean();return}
    r.querySelectorAll(".opts").forEach(o=>{const w=Math.max(...[...o.children].map(x=>Math.max(x.getBoundingClientRect().width,x.scrollWidth)));o.classList.add(w<=150?"o4":w<=320?"o2":"o1")});   // krótkie odpowiedzi obok siebie
    r.querySelectorAll(".pt").forEach(x=>{const n=x.querySelectorAll("img").length;if(n>1&&mmOf(x)>170)x.classList.add(n>3?"fg4":"fg2")});   // kilka rysunków (np. wykresy A–D): mniejsze, żeby zadanie zmieściło się na stronie
    if(p.grid)printPages(r,ts);
    if(p.card&&p.k&&ts.some(isClosed))r.insertAdjacentHTML("beforeend",answerCard(ts,num,prnName(p)+(p.level?" · poziom "+p.level:"")+" · wydruk nr "+no));
    savePrint(p);$("goM").value="";goRender();
    prnTitle=document.title;document.title=prnName(p)+" – wydruk nr "+no;document.documentElement.classList.add("prn-on");
    /* sprzątanie dopiero, gdy użytkownik wróci na stronę: na telefonie print() wraca od razu, a podgląd czyta stronę jeszcze później */
    window.print();
    setTimeout(()=>{const c=()=>{["pointerdown","keydown"].forEach(x=>removeEventListener(x,c,true));if(!prnBusy)prnClean()};["pointerdown","keydown"].forEach(x=>addEventListener(x,c,true))},800);
  }catch(e){prnClean();alert(e.message||"Nie udało się przygotować wydruku.")}
  finally{prnBusy=false;btn.disabled=false;st.textContent=old}}
function initPrint(){picks=new Set(parseIds(store.get(PICK_KEY)));updPrintBtn();$("goPrn").onclick=e=>openGo("print",e.currentTarget);$("goPLl").addEventListener("click",printsClick);$("goPL").addEventListener("toggle",()=>{if(!$("goPL").open)prnEd="";renderPrints()});
  $("goPLl").addEventListener("keydown",e=>{if(e.target.id!=="prnIn")return;if(e.key==="Enter"){e.preventDefault();endEdit(true)}else if(e.key==="Escape"){e.stopPropagation();endEdit(false)}});
  $("goM").onkeydown=e=>{if(e.key==="Enter")e.target.blur()};$("goG").onchange=e=>{go.grid=e.target.checked};$("goK2").onchange=e=>{go.card=e.target.checked};document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-pick]");if(b)togglePick(b)});
  addEventListener("storage",e=>{if(e.key===PICK_KEY||e.key===null){picks=new Set(parseIds(store.get(PICK_KEY)));updPrintBtn();markPicks()}})}

/* =====================================================================
   9c. APLIKACJA NA TELEFON (PWA): manifest.webmanifest + sw.js (generowany przez build_site.py)
       - Android (Chrome, Edge, Samsung Internet): systemowe okno „Zainstaluj” (beforeinstallprompt),
         a gdy przeglądarka go nie daje – instrukcja z menu ⋮,
       - iPhone/iPad: Safari nie ma przycisku instalacji – instrukcja „Udostępnij → Do ekranu początkowego”,
       - w zainstalowanej aplikacji sekcja jest ukryta, a pamięć oznaczona jako trwała,
         żeby system nie skasował postępu (localStorage) przy porządkowaniu miejsca.
   ===================================================================== */
let installEvt=null;
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const isAndroid=/Android/i.test(navigator.userAgent);
const TOUCH=!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches);
const isStandalone=()=>(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;
/* Strona startuje z pamięci telefonu (bez pobierania 1,4 MB przy każdym otwarciu). Nowa wersja przychodzi razem z nowym sw.js:
   instaluje się w tle, a gdy jest gotowa, pokazujemy pasek „Odśwież”. */
function initSW(){const sw=navigator.serviceWorker,had=!!sw.controller;let last=Date.now(),reg=null;
  const go=()=>sw.register("sw.js").then(r=>{reg=r}).catch(()=>{});
  if(document.readyState==="complete")go();else window.addEventListener("load",go);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&reg&&Date.now()-last>36e5){last=Date.now();reg.update().catch(()=>{})}});
  sw.addEventListener("controllerchange",()=>{if(!had||$("updBar"))return;
    const b=document.createElement("div");b.id="updBar";b.className="upd";b.innerHTML='Są nowe zadania. <button class="pri" type="button">Odśwież</button><button type="button" aria-label="Zamknij">✕</button>';
    b.querySelector(".pri").onclick=()=>location.reload();b.lastChild.onclick=()=>b.remove();document.body.appendChild(b)})}
function keepStorage(){try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}}
function initApp(){
  const box=$("appBox"),bg=$("appBg"),inst=$("appInst");
  if("serviceWorker" in navigator&&(location.protocol==="https:"||/[?&]sw=1/.test(location.search)))initSW();
  if(isStandalone()){box.hidden=true;keepStorage();return}
  if(isAndroid)$("appIos").classList.add("oth");else if(isIOS)$("appAnd").classList.add("oth");   // telefon: tylko przycisk dla tego systemu
  window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e});
  window.addEventListener("appinstalled",()=>{installEvt=null;keepStorage();box.hidden=true;close()});
  const url=location.origin+location.pathname;
  const close=()=>{bg.hidden=true;document.removeEventListener("keydown",onKey)};
  const onKey=e=>{if(e.key==="Escape")close()};
  const open=(title,html,canInstall)=>{$("appT").textContent=title;$("appSteps").innerHTML=html;inst.hidden=!canInstall;bg.hidden=false;
    document.addEventListener("keydown",onKey);(canInstall?inst:$("appClose")).focus()};
  const other=(dev)=>'<p class="appn">Ta strona jest otwarta na innym urządzeniu. Otwórz na '+dev+' adres <b>'+esc(url)+'</b> i tam naciśnij ten sam przycisk.</p>';
  const note='<p class="appn">Aplikacja to ta sama strona, dopasowana do telefonu: pełny ekran bez paska adresu, ikona na ekranie głównym i działanie bez internetu (zadania i rysunki są zapisane w telefonie). Nowe zadania pobiera sama, gdy jest internet. Zrobione zadania, wyniki i rozpoczęte arkusze zapisują się w aplikacji.</p>';
  inst.onclick=async()=>{if(!installEvt)return;installEvt.prompt();const r=await installEvt.userChoice.catch(()=>({}));installEvt=null;inst.hidden=true;
    if(r.outcome==="accepted"){keepStorage();$("appSteps").innerHTML='<p class="appok">Gotowe! Ikona „Matura mat.” jest na ekranie głównym.</p>'}};
  $("appAnd").onclick=()=>{
    if(installEvt&&isAndroid){inst.onclick();return}           // od razu systemowe okno instalacji
    open("Aplikacja na Androida",(isAndroid?"":other("telefonie z Androidem"))
      +'<ol class="apps"><li>Otwórz tę stronę w <b>Chrome</b> (albo Edge / Samsung Internet).</li><li>Naciśnij menu <b>⋮</b> w prawym górnym rogu.</li><li>Wybierz <b>„Zainstaluj aplikację”</b> (lub „Dodaj do ekranu głównego”) i potwierdź.</li><li>Aplikacja <b>„Matura mat.”</b> pojawi się na ekranie głównym i w liście aplikacji.</li></ol>'
      +note+(installEvt?'<p class="appn">Możesz też od razu zainstalować aplikację na tym urządzeniu:</p>':""),!!installEvt)};
  $("appIos").onclick=()=>{
    open("Aplikacja na iPhone'a / iPada",(isIOS?"":other("iPhonie lub iPadzie"))
      +'<ol class="apps"><li>Otwórz tę stronę w <b>Safari</b>.</li><li>Naciśnij <b>Udostępnij</b> <span class="shr" aria-hidden="true">⬆︎</span> (kwadrat ze strzałką – na dole ekranu, na iPadzie u góry).</li><li>Przewiń w dół i wybierz <b>„Do ekranu początkowego”</b>.</li><li>Naciśnij <b>„Dodaj”</b> – ikona <b>„Matura mat.”</b> pojawi się na ekranie początkowym.</li></ol>'
      +note+'<p class="appn"><b>Uwaga:</b> na iPhonie aplikacja ma własną pamięć – zaznaczenia zrobione wcześniej w Safari nie przenoszą się do niej same. Aby je przenieść, włącz w Safari „Synchronizację” („Ustawienia” u góry strony) i wpisz kod w aplikacji.</p>',false)};
  $("appClose").onclick=close;bg.onclick=e=>{if(e.target===bg)close()}}

/* =====================================================================
   9d. TELEFON: zwijane filtry i przycisk „Wstecz”
       - na wąskim ekranie przyciski filtrów są schowane pod „Filtry” (z liczbą włączonych),
       - otwarcie trybu nauki / arkusza / okna dodaje wpis w historii, więc „Wstecz” na Androidzie
         (i gest cofania) zamyka je, zamiast wychodzić z aplikacji.
   ===================================================================== */
function activeFilters(){let n=0;document.querySelectorAll("#fMore .seg").forEach(g=>{const b=g.querySelector('[aria-pressed="true"]');if(b&&b!==g.firstElementChild)n++});
  document.querySelectorAll("#fMore select").forEach(e=>{if(e.selectedIndex>0)n++});return n}
function updFilterToggle(){const b=$("fTog");if(b){const n=activeFilters();b.querySelector("span").textContent=n?" ("+n+")":""}}
function bindFilterToggle(){const b=$("fTog"),bar=document.querySelector(".bar");if(!b)return;
  b.onclick=()=>{const o=bar.classList.toggle("open");b.setAttribute("aria-expanded",o)};
  new MutationObserver(updFilterToggle).observe($("fMore"),{subtree:true,attributes:true,attributeFilter:["aria-pressed"],childList:true});
  $("fMore").addEventListener("change",updFilterToggle);updFilterToggle()}
const OVERLAYS=["study","goBg","rpBg","appBg","syBg","seBg","prBg","aiBg","izBg"];
const anyOpen=()=>OVERLAYS.some(id=>!$(id).hidden);
function closeTop(){
  if(!$("izBg").hidden){closeImg();return true}
  if(!$("prBg").hidden){closePrivacy();return true}if(aiAsk){aiAsk(false);return true}
  if(!$("goBg").hidden){closeGo();return true}
  if(!$("rpBg").hidden){closeReport();return true}
  if(!$("appBg").hidden){$("appClose").click();return true}
  if(!$("syBg").hidden){closeSync();return true}
  if(!$("seBg").hidden){closeSet();return true}
  if(!$("study").hidden){
    if(X&&!X.done){stopExam();$("study").hidden=true;document.body.style.overflow="";updExamBtn();return true}  // jak „Przerwij”
    if(S&&S.i<S.list.length&&S.res.length&&!confirm("Zakończyć naukę? Sprawdzone zadania są już zapisane."))return false;
    closeStudy();if(X===null)updExamBtn();return true}
  return true}
function initBack(){if(!window.history||!history.pushState)return;
  let busy=false;
  const sync=()=>{if(busy)return;const ov=history.state&&history.state.ov;
    if(anyOpen()&&!ov)history.pushState({ov:1},"");
    else if(!anyOpen()&&ov){busy=true;history.back()}};
  const mo=new MutationObserver(()=>setTimeout(sync,0));OVERLAYS.forEach(id=>mo.observe($(id),{attributes:true,attributeFilter:["hidden"]}));
  window.addEventListener("popstate",()=>{if(busy){busy=false;return}
    if(anyOpen()){if(!closeTop()||anyOpen())history.pushState({ov:1},"")}})}

/* =====================================================================
   9e. LICZNIK DO MATURY – data w MATURA_DATE (zmień na kolejny rok po maturze)
       - liczy pełne dni kalendarzowe w czasie lokalnym telefonu,
       - bez zegara: przelicza się przy starcie i po powrocie do aplikacji (oszczędza baterię),
       - w dniu matury: „Dziś matura – powodzenia!”, po maturze licznik znika.
   ===================================================================== */
const MATURA_DATE=[2027,5,5],MATURA_ROZ=[2027,5,11];   // rok, miesiąc (1–12), dzień – matura z matematyki: poziom podstawowy i rozszerzony (wybór w „Ustawieniach”)
function pl3(n,few,many){const a=n%10,b=n%100;return a>=2&&a<=4&&(b<12||b>14)?few:many}
function updCountdown(){const el=$("cd");if(!el)return;
  if(SET.cd==="off"){el.hidden=true;return}const roz=SET.cd==="pr",what=roz?" rozszerzonej":" z matematyki";
  const [y,m,d]=roz?MATURA_ROZ:MATURA_DATE,now=new Date(),day=new Date(y,m-1,d),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const n=Math.round((day-today)/864e5);
  if(n<0){el.hidden=true;return}
  el.hidden=false;el.classList.toggle("today",n===0);el.classList.toggle("soon",n>0&&n<=30);
  // części w <span> chowane na wąskich ekranach (CSS .cdx, .cdw, .cdk), żeby licznik mieścił się w 2 liniach
  const wd=day.toLocaleDateString("pl-PL",{weekday:"long"}),dm=day.toLocaleDateString("pl-PL",{day:"numeric",month:"long",year:"numeric"});
  const date='<span class="cdw">'+wd+", </span>"+dm;
  if(n===0){$("cdN").textContent="🍀";$("cdT").innerHTML='Dziś matura<span class="cdx">'+(roz?" rozszerzona":what)+'</span> – powodzenia!';$("cdD").innerHTML=date;return}
  const w=Math.floor(n/7);
  $("cdN").textContent=n;
  $("cdT").innerHTML=(n===1?"dzień":"dni")+' do matury<span class="cdx">'+what+'</span>'+(n===1?" – jutro!":"");
  $("cdD").innerHTML=date+(w>=1&&n>7?'<span class="cdk"> · ok. '+w+" "+(w===1?"tydzień":pl3(w,"tygodnie","tygodni"))+"</span>":"");
  $("cd").setAttribute("aria-label",n+" "+(n===1?"dzień":"dni")+" do matury"+what+", "+wd+", "+dm)}
function initCountdown(){updCountdown();document.addEventListener("visibilitychange",()=>{if(!document.hidden)updCountdown()})}

/* =====================================================================
   9b. POWIĘKSZONY UŁAMEK / POTĘGA / INDEKS / PIERWIASTEK (dymek)
      - najechanie myszą na ułamek, potęgę, indeks dolny (aₙ, log₂), pierwiastek stopnia n lub granicę (x→2 pod lim)
        (MathJax SVG: <g data-mml-node="mfrac|msup|msubsup|msub|mroot|munder">) pokazuje
        nad nim dymek z tym wyrażeniem ok. 2,6× większym; na telefonie – dotknięcie,
      - przy zagnieżdżeniu (ułamek w potędze, potęga w ułamku) powiększane jest całe zewnętrzne wyrażenie,
      - dymek to kopia SAMEGO powiększanego fragmentu SVG (viewBox przycięty do jego prostokąta) – bez ponownego składu MathJax,
        trafienie szukane w górę drzewa od dotkniętego znaku (prostokąty mierzone tylko przy trafieniu w tło wzoru),
      - chowa się po zjechaniu z ułamka, dotknięciu gdzie indziej, przewinięciu lub zmianie rozmiaru okna.
   ===================================================================== */
const FRAC_ZOOM = 2.6;                         // ile razy większy jest ułamek w dymku
const ZOOM_SEL=["mfrac","msup","msubsup","msub","mroot","munder"].map(n=>'g[data-mml-node="'+n+'"]').join();   // ułamki, potęgi, indeksy dolne (też podstawa logarytmu), pierwiastki stopnia n, granice (x→2 pod lim)
let fracTip=null,fracCur=null,fracRaf=0;
function fracAt(t,x,y){const c=t&&t.closest&&t.closest("mjx-container");if(!c)return null;
  // zwykle palec/kursor trafia w znak wzoru – wystarczy przejść w górę drzewa (bez mierzenia prostokątów);
  // najdalszy pasujący przodek = zewnętrzne wyrażenie
  let best=null;for(let n=t;n&&n!==c;n=n.parentNode)if(n.matches&&n.matches(ZOOM_SEL))best=n;if(best)return best;
  if(t.tagName!=="svg"&&t!==c)return null;      // trafienie w znak spoza ułamka/potęgi – nic do powiększenia
  for(const g of c.querySelectorAll(ZOOM_SEL)){const r=g.getBoundingClientRect();   // kolejność dokumentu: najpierw zewnętrzne
    if(x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)return g}return null}
/* palec: znaki pod „lim” i w wykładnikach mają kilka milimetrów – gdy stuknięcie nie trafi dokładnie, szukamy najbliższego wyrażenia do TAP_R px */
const TAP_R=14;
function fracNear(t,x,y){const g=fracAt(t,x,y);if(g)return g;
  const act=t.closest&&t.closest("button,a,input,select,textarea,label,summary"),near=act||t.parentElement||t;
  if(!t.closest("mjx-container")&&!near.querySelector("mjx-container"))return null;                 // zwykły przycisk lub tekst bez wzorów: bez szukania i mierzenia
  const seen=new Set();let best=null,bd=TAP_R+.01;
  for(const [dx,dy] of [[0,0],[0,-1],[0,1],[-1,0],[1,0]]){const e=document.elementFromPoint(x+dx*TAP_R,y+dy*TAP_R),c=e&&e.closest&&e.closest("mjx-container");if(!c||seen.has(c)||act&&!act.contains(c))continue;seen.add(c);
    for(const n of c.querySelectorAll(ZOOM_SEL)){if(n.parentNode.closest(ZOOM_SEL))continue;const r=n.getBoundingClientRect(),d=Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom));if(d<bd){bd=d;best=n}}}
  return best}
function showFrac(g){if(g===fracCur)return;const c=g.closest("mjx-container"),svg=c&&c.querySelector("svg"),vb=svg&&svg.viewBox.baseVal;
  const r=g.getBoundingClientRect(),s=svg?svg.getBoundingClientRect():null,pad=1;if(!vb||!vb.width||!s.width||!r.width){hideFrac();return}
  const w=r.width+2*pad,h=r.height+2*pad,k=Math.min(FRAC_ZOOM,(innerWidth-40)/w);if(k<1.2){hideFrac();return}
  const kx=vb.width/s.width,ky=vb.height/s.height,NS="http://www.w3.org/2000/svg";
  // kopiowany jest tylko powiększany fragment (nie cały wzór): nowy <svg> + przekształcenie rodzica fragmentu
  // (fontCache:"none" – znaki są ścieżkami wewnątrz fragmentu, nie potrzeba <defs>)
  const m=svg.getScreenCTM().inverse().multiply(g.parentNode.getScreenCTM()),cl=document.createElementNS(NS,"svg"),wrap=document.createElementNS(NS,"g");
  wrap.setAttribute("transform","matrix("+[m.a,m.b,m.c,m.d,m.e,m.f].join(" ")+")");wrap.setAttribute("fill","currentColor");wrap.setAttribute("stroke","currentColor");wrap.setAttribute("stroke-width","0");
  wrap.appendChild(g.cloneNode(true));cl.appendChild(wrap);
  cl.setAttribute("viewBox",[vb.x+(r.left-s.left-pad)*kx,vb.y+(r.top-s.top-pad)*ky,w*kx,h*ky].join(" "));
  cl.setAttribute("width",w*k);cl.setAttribute("height",h*k);cl.setAttribute("aria-hidden","true");
  if(!fracTip){fracTip=document.createElement("div");fracTip.className="ftip";fracTip.setAttribute("aria-hidden","true");document.body.appendChild(fracTip)}
  fracTip.replaceChildren(cl);fracTip.hidden=false;if(!fracCur)addEventListener("scroll",onFracScroll,{capture:true,passive:true});fracCur=g;
  const tw=fracTip.offsetWidth,th=fracTip.offsetHeight;let x=r.left+r.width/2-tw/2,y=r.top-th-10;if(y<8)y=r.bottom+10;
  fracTip.style.left=Math.max(8,Math.min(x,innerWidth-tw-8))+"px";fracTip.style.top=Math.max(8,y)+"px"}
function hideFrac(){if(fracTip){fracTip.hidden=true;fracTip.replaceChildren()}if(fracCur)removeEventListener("scroll",onFracScroll,{capture:true});fracCur=null}   // kopia SVG zwalniana od razu
/* telefon: brak nasłuchu ruchu myszy; dymek po stuknięciu (click – nie przy rozpoczęciu przewijania),
   nasłuch przewijania tylko wtedy, gdy dymek jest widoczny */
const onFracScroll=()=>hideFrac();
function bindFracZoom(){let pt="mouse";
  if(matchMedia("(any-hover:hover)").matches){
    document.addEventListener("pointermove",e=>{if(e.pointerType!=="mouse"||fracRaf)return;const t=e.target,x=e.clientX,y=e.clientY;
      fracRaf=requestAnimationFrame(()=>{fracRaf=0;const g=fracAt(t,x,y);if(g)showFrac(g);else if(fracCur)hideFrac()})},{passive:true});
    document.addEventListener("mouseleave",hideFrac)}
  document.addEventListener("pointerdown",e=>{pt=e.pointerType},{passive:true});
  document.addEventListener("click",e=>{if(pt==="mouse")return;const g=fracNear(e.target,e.clientX,e.clientY);if(g)showFrac(g);else if(fracCur)hideFrac()});
  addEventListener("resize",()=>{if(fracCur)hideFrac()})}

/* =====================================================================
   9f. POWIĘKSZONY RYSUNEK (#izBg)
      - kliknięcie rysunku w zadaniu (lista, nauka, arkusz, wyniki) otwiera go na całym ekranie,
      - kolejne kliknięcie rysunku przybliża go bardziej w tym miejscu (przewijanie palcem / myszą) i z powrotem,
      - zamyka: ✕, kliknięcie tła, Escape, „Wstecz” na telefonie.
   ===================================================================== */
const IMG_FIT_MAX=3,IMG_ZOOM=2.2,IMG_PINCH=6;  // najwyżej ile razy większy od oryginału po otwarciu; przybliżenie po kliknięciu (telefon); granica dla dwóch palców
let izFrom=null,izK=1,izAt=0,izOvf="";
function imgFit(){const im=$("izImg"),w=im.naturalWidth||+izFrom.getAttribute("width")||300,h=im.naturalHeight||+izFrom.getAttribute("height")||300;
  return[w,h,innerWidth<=640?Math.min(innerWidth/w,(innerHeight-120)/h):Math.min((innerWidth-24)/w,(innerHeight-(innerHeight<500?24:120))/h,IMG_FIT_MAX)]}   // telefon poziomo: cała wysokość na rysunek
function sizeImg(){const im=$("izImg"),[w,h,f]=imgFit(),big=izK>1.02;im.style.width=w*f*izK+"px";im.style.height=h*f*izK+"px";im.classList.toggle("izb",big);
  $("izHint").textContent=(TOUCH?"Dotknij rysunku":"Kliknij rysunek")+(big?": cały":": przybliż")+(TOUCH?" · dwa palce: wielkość":"")}
/* przybliżenie k; punkt rysunku o ułamkowych współrzędnych (fx, fy) trafia w miejsce ekranu (cx, cy) */
function zoomImg(k,fx,fy,cx,cy){const im=$("izImg"),bg=$("izBg");izK=k;sizeImg();const n=im.getBoundingClientRect();
  bg.scrollLeft+=n.left+fx*n.width-cx;bg.scrollTop+=n.top+fy*n.height-cy}
const fracIn=(el,x,y)=>{const r=el.getBoundingClientRect();return[(x-r.left)/r.width,(y-r.top)/r.height]};
/* otwiera się zawsze cały rysunek (na telefonie na szerokość ekranu); przybliżanie dopiero dotknięciem lub dwoma palcami */
function openImg(el){izFrom=el;izK=1;izAt=Date.now();const im=$("izImg");im.onload=sizeImg;im.src=el.currentSrc||el.src;
  izOvf=document.body.style.overflow;document.body.style.overflow="hidden";$("izBg").hidden=false;sizeImg();
  $("izClose").focus({preventScroll:true})}
function closeImg(){$("izBg").hidden=true;$("izImg").onload=null;$("izImg").removeAttribute("src");document.body.style.overflow=izOvf;
  if(izFrom&&izFrom.isConnected)izFrom.focus({preventScroll:true});izFrom=null}
function toggleImg(x,y){const p=fracIn($("izImg"),x,y);zoomImg(izK>1.02?1:innerWidth>700&&!TOUCH?1.6:IMG_ZOOM,p[0],p[1],innerWidth/2,innerHeight/2)}
function bindImgZoom(){const bg=$("izBg"),fig=e=>e.target.closest&&e.target.closest("img.fi");
  document.addEventListener("click",e=>{const im=fig(e);if(im)openImg(im)});
  let pz=null;const two=e=>{const[a,b]=e.touches;return{d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}};
  bg.addEventListener("touchstart",e=>{pz=e.touches.length===2?two(e):null},{passive:true});
  bg.addEventListener("touchmove",e=>{if(!pz||e.touches.length!==2)return;e.preventDefault();const t=two(e),p=fracIn($("izImg"),pz.x,pz.y);
    zoomImg(Math.max(1,Math.min(IMG_PINCH,izK*t.d/pz.d)),p[0],p[1],t.x,t.y);pz=t},{passive:false});
  bg.addEventListener("touchend",()=>{pz=null},{passive:true});
  bg.addEventListener("click",e=>{if(Date.now()-izAt<350)return;            // drugi klik dwukliku, którym otwarto rysunek
    if(e.target===$("izImg"))toggleImg(e.clientX,e.clientY);else closeImg()});
  document.addEventListener("keydown",e=>{
    if(!bg.hidden){if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();closeImg()}
      else if(e.key==="Tab")e.preventDefault();return}                      // jedyny przycisk w oknie to ✕
    if((e.key==="Enter"||e.key===" ")&&fig(e)){e.preventDefault();e.stopImmediatePropagation();openImg(fig(e))}},true);
  addEventListener("resize",()=>{if(!bg.hidden)sizeImg()})}

/* =====================================================================
   9g. POWRÓT PO ODŚWIEŻENIU (np. pasek „Są nowe zadania”): nauka, arkusz na czas, wynik i historia otwierają się w tym samym miejscu.
       - VIEW_KEY w sessionStorage: zapis przy wyjściu ze strony lub schowaniu karty, znika po zamknięciu karty,
       - nauka: lista zadań, wyniki, wpisana treść i sprawdzona odpowiedź (S.fin – jak sprawdzono, S.ai – ocena AI); sprawdzenie
         odtwarza się przy S.rs = true, żeby nie zapisać wyniku drugi raz. Arkusz ma własny zapis (EXAM_KEY), tu tylko to, że był otwarty.
   ===================================================================== */
const VIEW_KEY="cke_view_v1",RELOAD_MAX=15000;   // ms: tyle może trwać odświeżenie, żeby arkusz nie pytał o czas nieobecności
const pfPicked=()=>[...document.querySelectorAll("#studyBody [data-pf]")].map(g=>{const b=g.querySelector('[aria-pressed="true"]');return b?b.dataset.v:""});
function saveView(){let v={};
  if(!$("study").hidden){
    if(X)v=X.hist?{m:"hres",hid:X.hid}:{m:"exam"};
    else if(HV)v={m:"hist"};
    else if(S)v={m:"study",ids:S.list.map(t=>t.id),i:S.i,res:S.res.map(r=>[r.t.id,r.ok]),fin:S.answered?S.fin:null,ai:S.ai,
      in:$("sIn")?$("sIn").value:"",work:$("sWork")?$("sWork").value:"",blk:[...document.querySelectorAll("#studyBody .blk")].map(b=>b.value),pf:pfPicked()};
    v.y=$("study").scrollTop}
  sess.set(VIEW_KEY,v)}
function restoreStudy(v){const ok=id=>!!byId[id],cur=v.ids[v.i],list=v.ids.filter(ok).map(id=>byId[id]);if(!list.length)return;
  startStudy(list);S.i=v.ids.slice(0,v.i).filter(ok).length;S.res=v.res.filter(r=>ok(r[0])).map(r=>({t:byId[r[0]],ok:r[1]}));renderStudy();
  if(!ok(cur))return;   // podsumowanie albo zadanie usunięte z bazy
  if($("sIn")){$("sIn").value=v.in;showPreview($("sIn"),true)}if($("sWork"))$("sWork").value=v.work;
  document.querySelectorAll("#studyBody .blk").forEach((b,k)=>{b.value=v.blk[k]||""});
  document.querySelectorAll("#studyBody [data-pf]").forEach((g,k)=>g.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.v===v.pf[k])));
  const f=v.fin,last=S.res[S.res.length-1];if(!f)return;
  S.rs=true;
  try{if(f.k==="abcd")checkAbcd(f.v);else if(f.k==="pf"){if(pfPicked().every(Boolean))checkPf()}else if(f.k==="open")checkOpen(f.skip);
    else if(f.k==="self")selfCheck(f.ok);else if(f.k==="ai"){if($("sWork"))$("sWork").disabled=true;S.fin=f;finishItem(f.ok,aiHTML(f.o,S.list[S.i].points))}}
  finally{S.rs=false}
  if(!S.answered){S.res.pop();return}
  if(f.ov)overrideUI();if(v.ai)aiStudyShow(v.ai);
  if(last&&last.ok){const fb=document.querySelector("#sFb .fb.bad");if(fb)fb.className="fb good"}}
function restoreView(){const v=sess.get(VIEW_KEY),nav=performance.getEntriesByType&&performance.getEntriesByType("navigation")[0];sess.set(VIEW_KEY,{});
  if(!v.m||location.hash&&!(nav&&nav.type==="reload"))return;   // link do zadania otwarty w tej samej karcie
  try{
    if(v.m==="study")restoreStudy(v);
    else if(v.m==="exam"){X=loadExam();if(!X)return;if(X.away&&Date.now()-X.away<RELOAD_MAX){delete X.away;saveExam()}openExam()}
    else if(v.m==="hist"||v.m==="hres"){renderHistory();if(v.m==="hres")openHist(v.hid)}
  }catch(e){console.error(e);closeStudy();return}
  const st=$("study"),y=v.y||0;st.scrollTop=y;const y1=st.scrollTop;
  if(y1<y)loadSolutions().then(()=>{if(st.scrollTop===y1)st.scrollTop=y})}   // rozwiązanie doczytuje się chwilę później
function initView(){restoreView();addEventListener("pagehide",saveView);document.addEventListener("visibilitychange",()=>{if(document.hidden)saveView()})}

/* =====================================================================
   9b. ZADANIA PRYWATNE (plik z dysku użytkownika; opis przy PRYW_KEY)
      - okno otwiera adres strony z #prywatne albo wpisanie „#prywatne” w wyszukiwarce (aplikacja na telefonie nie ma paska adresu),
      - plik zastępuje poprzedni; po zmianie strona się odświeża, bo listy, filtry i arkusze powstają przy starcie.
   ===================================================================== */
function openPryw(){if($("pwBg"))return;const n=TASKS.filter(t=>t.pryw).length,bg=document.createElement("div");bg.className="mbg";bg.id="pwBg";
  bg.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="pwT"><h3 id="pwT">Prywatne zadania</h3><p>'+(n?"Wczytane na tym urządzeniu: "+n+". Nowy plik je zastąpi.":"Wczytaj plik z zadaniami.")+' Zostaną tylko w tej przeglądarce. Treść zadania jest wysyłana jedynie wtedy, gdy ocenia je AI.</p><label for="pwF">Plik JSON</label><input type="file" id="pwF" accept=".json,application/json"><div class="st" id="pwSt" role="status"></div><div class="btns">'+(n?'<button id="pwDel">Usuń z urządzenia</button>':"")+'<button id="pwX">Zamknij</button></div></div>';
  document.body.appendChild(bg);
  const st=(m,c)=>{$("pwSt").textContent=m;$("pwSt").className="st "+c},esc1=e=>{if(e.key==="Escape")close()},close=()=>{bg.remove();document.removeEventListener("keydown",esc1);if(location.hash==="#prywatne")clearHash()},
    again=()=>{clearHash();location.reload()};
  document.addEventListener("keydown",esc1);$("pwX").onclick=close;bg.addEventListener("mousedown",e=>{if(e.target===bg)close()});
  if(n)$("pwDel").onclick=()=>{store.del(PRYW_KEY);again()};
  $("pwF").onchange=async e=>{const f=e.target.files[0];if(!f)return;const txt=await f.text(),l=prywTasks(txt);let all=0;try{all=JSON.parse(txt).zadania.length}catch(x){}
    if(!l.length||l.length!==all){st(all?"Plik ma błędne zadania ("+(all-l.length)+" z "+all+"). Nic nie zmieniono.":"To nie jest plik z zadaniami.","er");return}
    if(!store.set(PRYW_KEY,JSON.stringify({zadania:l}))){st("Przeglądarka nie pozwala zapisać pliku (brak miejsca albo tryb prywatny).","er");return}
    st("Wczytano zadania: "+l.length+".","ok");again()};
  $("pwF").focus()}
function initPryw(){const f=()=>{if(location.hash==="#prywatne")openPryw()};f();addEventListener("hashchange",f)}

/* =====================================================================
   10. START
   ===================================================================== */
$("tot").textContent=TASKS.length+" zadań";
bindMail();bindPrivacy();bindAi();initStart();initPrint();loadDone();loadResults();initSet();loadFilters();bindList();bindDone();bindReport();bindStudy();bindToTop();bindFracZoom();bindImgZoom();bindWays();initCountdown();bindFilterToggle();initApp();initBack();initEditor();if(!applyHash())applyFilters();initView();initPryw();initSync();initRemote();

