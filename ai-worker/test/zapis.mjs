/* Porządkowanie zapisu wzorów i punktów (bez modelu, nie zużywa limitu): node test/zapis.mjs */
import assert from "node:assert";
import { normMath, wrapMath, readResult, cleanItem, estCost } from "../src/ocena.js";
const f = s => wrapMath(normMath(s)), eq = (a, b) => assert.strictEqual(f(a), b);
eq("\\[\\Delta = b^{2}-4c<0.\\]", "$\\Delta = b^{2}-4c<0.$");
eq("$$V=\\frac{a}{4}\\cdot H.$$", "$V=\\frac{a}{4}\\cdot H.$");
eq("Mamy\n$$\nx=1\n$$\nkoniec", "Mamy\n$x=1$\nkoniec");
eq("Stąd \\(x=2\\) lub $x=3$.", "Stąd $x=2$ lub $x=3$.");
eq("$x$ ujemne (\\{-3,-2\\}) i $y$", "$x$ ujemne ($\\{-3,-2\\}$) i $y$");
eq("$x\\in\\{1,2\\}$ gotowe", "$x\\in\\{1,2\\}$ gotowe");
eq("A: $x=1.$\n$$\nWynik: $\\[P=\\frac{1}{2}.$", "A: $x=1.$\n\nWynik: $P=\\frac{1}{2}.$");
eq("$\\[P=2\\]$ i $\\[a=1\\]$", "$P=2$ i $a=1$");
eq("$f(x)=\\begin{cases}1\\\\[2pt]2\\end{cases}$", "$f(x)=\\begin{cases}1\\\\[2pt]2\\end{cases}$");
eq("Zwykłe zdanie (1), bez wzoru.", "Zwykłe zdanie (1), bez wzoru.");
eq("Zatem $x\\in\\left(\\frac{2}{3},\\,2\\right)$.", "Zatem $x\\in\\left(\\frac{2}{3},\\,2\\right)$.");
eq("2a_1 - 510 = 990", "$2a_1 - 510 = 990$");
const it = cleanItem({ id: "a", points: 2, hitK: 1, hitN: 2, question: "q", work: "w" });
const oc = o => readResult({ choices: [{ message: { content: JSON.stringify({ blad: "", wyjasnienie: "", dalej: "", ...o }) } }] }, it);
assert.deepStrictEqual([oc({ status: "niedokonczone", punkty: 2 }).punkty, oc({ status: "brak", punkty: 0 }).status, oc({ status: "brak", punkty: 0 }).punkty, oc({ status: "pelne", punkty: 9 }).punkty], [1, "niedokonczone", 1, 2]);
assert.throws(() => readResult({ choices: [{ message: { content: "" }, finish_reason: "length" }] }, it));
/* „\” na końcu linii znika, wiersze układu równań w $$…$$ zostają */
const dal = s => oc({ status: "bledne", punkty: 0, dalej: s, wyjasnienie: s }), czy = (s, x) => { const o = dal(s); assert.strictEqual(o.dalej, x); assert.strictEqual(o.wyjasnienie, x); };
czy("Zapisz $x<0$.\\\nOblicz $\\Delta=49$. \\\\ \nWynik: $x=2$.\\", "Zapisz $x<0$.\nOblicz $\\Delta=49$.\nWynik: $x=2$.");
czy("Bez wzoru.\\\nDalej 2+\nkoniec", "Bez wzoru.\nDalej 2+\nkoniec");
czy("$$\\begin{cases}x=1\\\\\ny=2\\end{cases}$$", "$\\begin{cases}x=1\\\\ y=2\\end{cases}$");
assert.throws(() => oc({ status: "x", punkty: 1 }));
assert(estCost("@cf/openai/gpt-oss-120b", it) > 90);
console.log("zapis: ok");
