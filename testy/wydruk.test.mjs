/* Drukowanie: prawdziwy PDF z Chrome, karta odpowiedzi, nazwy, lista wydruków. */
export const ekrany = ["komputer", "telefon", "maly"];
export default async function ({ w, p, ekran }) {
  await p.ev("window.print=()=>{}");
  const drukuj = async (ust, nazwa = "") => {
    await p.ev(`openGo("print",goPrn);${ust};goRender();goM.value=${JSON.stringify(nazwa)};goGo.click()`);
    if (!await p.az(`document.documentElement.classList.contains("prn-on")`, 40000)) throw new Error("Wydruk się nie przygotował");
    const d = await p.ev(`(()=>{const q=s=>[...prn.querySelectorAll(s)];return{zad:q(".pt").length,strony:q(".pg").length,karta:q(".prk").length,maxMm:Math.max(0,...q(".pg").map(mmOf)),naglowek:prn.querySelector(".prh").innerText,surowe:prn.textContent.includes("$"),tytul:document.title}})()`);
    const b = Buffer.from((await p.cdp("Page.printToPDF", { preferCSSPageSize: true })).data, "base64").toString("latin1"); d.pdf = (b.match(/\/Type\s*\/Page\b/g) || []).length;
    await new Promise(r => setTimeout(r, 900)); await p.ev(`document.body.dispatchEvent(new Event("pointerdown",{bubbles:true}));closeGo()`); d.sprzatniete = await p.ev(`!document.getElementById("prn")`); return d;
  };
  const cke = `go.what="cke";go.level="podstawowy"`;
  if (ekran !== "maly") {
    const a = await drukuj(cke + ";go.grid=true;go.card=true", " Klasówka <b> ");
    w.ok("arkusz z kratką: strony PDF zgodne z układem + karta odpowiedzi", a.pdf === a.strony + 1 && a.karta === 1 && a.maxMm <= 269, a);
    w.ok("własna nazwa na kartce i w nazwie pliku, wzory złożone", a.naglowek.startsWith("Klasówka <b>\n") && a.tytul.startsWith("Klasówka <b>") && !a.surowe, a); w.ok("po wydruku strona wraca do normy", a.sprzatniete);
    const b = await drukuj(cke + ";go.grid=false;go.card=false"); w.ok("bez kratki jest krócej, ta sama nazwa i numer zostają", b.pdf < a.pdf && !b.karta && b.naglowek.includes("Klasówka") && b.naglowek.includes("Wydruk nr 1"), b);
    const c = await drukuj(`go.what="set";go.n=5;go.grid=true;go.card=true`); w.ok("zestaw: 5 zadań, bez karty, kolejny numer", c.zad === 5 && !c.karta && c.naglowek.includes("Wydruk nr 2"), c);
  }
  /* lista „Twoje wydruki” */
  await p.ev(`store.set(PRN_KEY,JSON.stringify([3,2,1].map(n=>({nr:n,name:"Automat "+n,own:n===3?"Klasówka na środę":"",ids:TASKS.slice(n*9,n*9+5).map(t=>t.id),k:"",level:"podstawowy",t:Date.now()+n}))));openGo("print",goPrn);goPL.open=true`);
  await p.az(`document.querySelectorAll(".prw1").length===3`); const id = await p.ev("Object.fromEntries(loadPrints().map(x=>[x.nr,x.id]))"), nazwy = () => p.ev("loadPrints().map(prnName).join('|')"), olowek = n => `[data-prn="${id[n]}"]`;
  await p.klik(olowek(2)); await p.pisz("Powtórka"); await p.ev("goRender()"); w.ok("wpisywana nazwa nie ginie przy odrysowaniu okna", await p.ev("prnIn.value") === "Powtórka");
  await p.klik('[data-pre="1"]'); w.ok("zapis nazwy", await nazwy() === "Klasówka na środę|Powtórka|Automat 1", await nazwy());
  await p.klik(olowek(2)); await p.pisz("X"); await p.klawisz("Escape"); w.ok("Escape anuluje zmianę, a okno zostaje", await nazwy() === "Klasówka na środę|Powtórka|Automat 1" && await p.ev("!goBg.hidden"));
  await p.klik(olowek(3)); await p.ev(`prnIn.value=""`); await p.klawisz("Enter"); w.ok("pusta nazwa przywraca automatyczną", await nazwy() === "Automat 3|Powtórka|Automat 1", await nazwy());
  w.ok("przyciski mieszczą się w wierszu", await p.ev(`[...document.querySelectorAll(".prw1")].every(r=>[...r.querySelectorAll(".btns button")].every(b=>b.getBoundingClientRect().right<=r.getBoundingClientRect().right+1))`));
  await p.klik(`[data-prs="${id[2]}"]`); w.ok("„Rozwiązania” pokazuje tylko zadania z wydruku", await p.az(`goBg.hidden&&filtered.length===5&&filtered[0]===TASKS[18]&&oneTxt.textContent.includes("Powtórka")`, 3000));
}
