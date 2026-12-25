/* Pliki strony i losowanie arkuszy (bez klikania). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "./narzedzia.mjs";
export const ekrany = ["komputer"];
export default async function ({ w, strona, nowa }) {
  const cz = f => readFileSync(join(REPO, f), "utf8").replace(/\r\n/g, "\n").trim(), html = cz("index.html");
  w.ok("index.html jest zbudowany z aktualnych źródeł (inaczej: python build_site.py)", html.includes(cz("src/app.js")) && html.includes(cz("src/styles.css")));
  const p = await nowa("komputer", strona);
  const cz2 = await p.ev(`(()=>{const zle=[];for(const t of TASKS){const l=sibsOf(t,t.sheet),k=t.number.includes(".");if(k!==!!l.length||l.length&&!l.some(x=>x[0]===t.id))zle.push(t.id)}return zle})()`);
  w.ok("każde zadanie z częściami (np. 18.1) ma komplet przycisków", !cz2.length, cz2);
  const r = await p.ev(`(()=>{const o={};for(const lv of ["podstawowy","rozszerzony"]){const z={};const d=(k,v)=>{z[k]=z[k]?[Math.min(z[k][0],v),Math.max(z[k][1],v)]:[v,v]};
    for(let i=0;i<200;i++){const ids=randomSheet(lv),T=ids.map(x=>byId[x]),c=T.filter(isClosed),pkt=l=>l.reduce((a,t)=>a+t.points,0);let n=0,m=0;T.forEach(t=>{n=isClosed(t)?n+1:0;m=Math.max(m,n)});
      d("suma",pkt(T));d("zamkniete",pkt(c));d("otwarteZad",T.length-c.length);d("seria",m);d("pierwszeOtwarte",T.findIndex(t=>!isClosed(t))+1);d("powtorki",ids.length-new Set(ids).size);d("spozaPodstawy",T.filter(t=>t.core&&t.core.s==="poza").length)}
    o[lv]=z}return o})()`), P = r.podstawowy, R = r.rozszerzony, w1 = (z, a, b) => z[0] >= a && z[1] <= b;
  w.ok("losowy podstawowy: zawsze 50 pkt", w1(P.suma, 50, 50), P);
  w.ok("losowy podstawowy: jak na CKE, 23–27 pkt za zamknięte i 8–13 zadań otwartych", w1(P.zamkniete, 23, 27) && w1(P.otwarteZad, 8, 13), P);
  w.ok("losowy podstawowy: zamknięte przemieszane z otwartymi", P.seria[1] <= 12 && P.pierwszeOtwarte[1] <= 10, P);
  w.ok("losowy rozszerzony: 50 pkt, same otwarte", w1(R.suma, 50, 50) && w1(R.zamkniete, 0, 0), R);
  w.ok("losowe: bez powtórek", P.powtorki[1] === 0 && R.powtorki[1] === 0, r);
}
