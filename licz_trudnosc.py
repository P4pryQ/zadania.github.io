#!/usr/bin/env python3
"""licz_trudnosc.py – trudność zadań do skali trudności arkuszy (0–100) -> trudnosc.json.

Dane:   build/tasks.clean.json, wyniki_cke.json (procent punktów za każde zadanie z matur w terminie głównym 2020–2026).
Wynik:  trudnosc.json: "zadania" {id: oczekiwany % punktów u przeciętnego absolwenta liceum}.
        Trudność arkusza liczy strona (src/app.js, sheetDiff): 50 + 50 · (wzór − logit(średniego % arkusza)),
        gdzie wzór to przeciętny arkusz formuły 2023 na tym poziomie.

Metoda: logit procentu z danych CKE = efekt rocznika + cechy zadania (trudność, typ, punkty, dział, umiejętności…), regresja grzbietowa.
        Zadania z danymi CKE dostają zmierzoną wartość bez wpływu rocznika, pozostałe przewidywaną. Średnie roczników różnią się i przez arkusz,
        i przez zdających, a danych do rozdzielenia nie ma – przyjęto po połowie (ROCZNIK).
        Sprawdzenie (--sprawdz): przewidywanie każdego roku z pozostałych.

Użycie: python licz_trudnosc.py              # po dodaniu arkuszy albo danych CKE; potem python build_site.py
        python licz_trudnosc.py --sprawdz
        python licz_trudnosc.py --dopisz plik.json   # pole „lz” w pliku z zadaniami prywatnymi
"""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
KARA, WAGA_UM, ROCZNIK = 5, .7, .5
LV = ("podstawowy", "rozszerzony")
logit = lambda p: math.log(p / (1 - p))
sigm = lambda z: 1 / (1 + math.exp(-z))
wczytaj = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))


def cechy(t, sekcje, um):
    d = t["difficulty"]
    f = [d == "średnie", d == "trudne", t["type"] == "abcd", t["type"] == "pf", t["type"] == "proof", math.log(t["points"]),
         math.log(len(t["solution"]) + 100) - 6, math.log(len(re.sub(r"\[\[.*?\]\]", "", t["question"])) + 50) - 5.5, bool(t.get("has_figure"))]
    s = set(t.get("skills") or [])
    return [float(x) for x in f] + [.7 * (t["section"] == x) for x in sekcje] + [WAGA_UM * (x in s) for x in um]


def rozwiaz(A, b):
    n = len(b)
    M = [r[:] + [b[i]] for i, r in enumerate(A)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(M[r][i]))
        M[i], M[p] = M[p], M[i]
        for r in range(i + 1, n):
            q = M[r][i] / M[i][i]
            if q:
                M[r] = [x - q * y for x, y in zip(M[r], M[i])]
    x = [0.0] * n
    for i in range(n - 1, -1, -1):
        x[i] = (M[i][n] - sum(M[i][j] * x[j] for j in range(i + 1, n))) / M[i][i]
    return x


def arkusze(tasks):
    s = {}
    for t in tasks:
        for a in [t] + (t.get("also") or []):
            s.setdefault((t["level"], a["sheet"]), {})[str(a["number"])] = t
    return s


def pomiary(ark):
    """[(klucz arkusza, zadanie, logit)] – logity przesunięte tak, by średnia arkusza była równa średniej absolwentów liceów."""
    out = []
    for a in wczytaj(ROOT / "wyniki_cke.json")["arkusze"]:
        k = (a["poziom"], a["arkusz"])
        z = [(ark[k][n], logit(min(.98, max(.02, p / 100)))) for n, p in a["zadania"].items()]
        if len(z) != len(ark[k]):
            sys.exit(f"BŁĄD: {k}: inna liczba zadań niż w wyniki_cke.json")
        w, lo, hi = sum(t["points"] for t, _ in z), -3.0, 3.0
        for _ in range(50):
            m = (lo + hi) / 2
            if sum(t["points"] * sigm(x + m) for t, x in z) / w < a["licea"] / 100:
                lo = m
            else:
                hi = m
        out += [(k, t, x + m) for t, x in z]
    return out


def ucz(dane, sekcje, um):
    ks = sorted({k for k, _, _ in dane})
    A = [[float(k == q) for q in ks] + cechy(t, sekcje, um) for k, t, _ in dane]
    Y = [z for _, _, z in dane]
    n = len(A[0])
    G = [[sum(r[i] * r[j] for r in A if r[i]) for j in range(n)] for i in range(n)]
    for i in range(n):
        G[i][i] += KARA if i >= len(ks) else 1e-6
    b = rozwiaz(G, [sum(r[i] * y for r, y in zip(A, Y)) for i in range(n)])
    res = [y - sum(x * c for x, c in zip(r, b)) for r, y in zip(A, Y)]
    return dict(zip(ks, b)), b[len(ks):], math.sqrt(sum(e * e for e in res) / len(res))


def main():
    tasks = wczytaj(ROOT / "build" / "tasks.clean.json")
    ark = arkusze(tasks)
    sekcje = sorted({t["section"] for t in tasks})
    um = sorted({s for t in tasks for s in t.get("skills") or []})
    dane = pomiary(ark)
    um = [s for s in um if any(s in (t.get("skills") or []) for _, t, _ in dane)]   # bez danych waga i tak byłaby zerem
    il = lambda t, w: sum(x * c for x, c in zip(cechy(t, sekcje, um), w))

    if "--sprawdz" in sys.argv:
        for lv in LV:
            P, R = [], []
            for k in sorted({k for k, _, _ in dane if k[0] == lv}):
                rok = re.search(r"\d{4}", k[1])[0]
                _, w, _ = ucz([d for d in dane if rok not in d[0][1]], sekcje, um)
                q = [(z, il(t, w)) for kk, t, z in dane if kk == k]
                m = [sum(c) / len(q) for c in zip(*q)]
                P += [(a - m[0], b - m[1]) for a, b in q]
                g = [(t["points"] * sigm(z) * (1 - sigm(z)), z - il(t, w)) for kk, t, z in dane if kk == k]
                R.append(50 * sum(a * b for a, b in g) / sum(a for a, _ in g))
            r = sum(a * b for a, b in P) / math.sqrt(sum(a * a for a, _ in P) * sum(b * b for _, b in P))
            print(f"{lv}: zadań {len(P)}, korelacja przewidywania z danymi CKE {r:.2f}")
            s = sum(R) / len(R)   # zawiera też różnice między rocznikami, więc to raczej górne oszacowanie błędu
            print(f"   błąd trudności arkusza (punkty skali): typowo ±{math.sqrt(sum((x - s) ** 2 for x in R) / (len(R) - 1)):.0f}, największy ±{max(abs(x - s) for x in R):.0f}")
        return

    ef, w, sg = ucz(dane, sekcje, um)
    sr = {lv: sum(v for k, v in ef.items() if k[0] == lv) / sum(k[0] == lv for k in ef) for lv in LV}
    wez = [(-1.5, .13), (-.5, .37), (.5, .37), (1.5, .13)]                           # rozrzut zadań wokół przewidywania
    przew = lambda t: sum(q * sigm(sr[t["level"]] + il(t, w) + g * sg) for g, q in wez)
    lz = {t["id"]: przew(t) for t in tasks}
    zm = {}
    for k, t, z in dane:
        zm.setdefault(t["id"], []).append(sigm(z - (1 - ROCZNIK) * (ef[k] - sr[k[0]])))
    lz.update({i: sum(v) / len(v) for i, v in zm.items()})

    if "--dopisz" in sys.argv:
        p = Path(sys.argv[sys.argv.index("--dopisz") + 1])
        d = wczytaj(p)
        for t in d["zadania"]:
            t["lz"] = round(100 * przew(t))
        p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        print("Dopisano trudność do", p)
        return

    lz = {i: round(100 * v) for i, v in lz.items()}
    sred = {k: sum(t["points"] * lz[t["id"]] for t in v.values()) / sum(t["points"] for t in v.values()) / 100 for k, v in ark.items()}
    nowa = lambda k: not re.search("formuła 2015|stara matura", k[1])
    wzor = {lv: round(sum(logit(s) for k, s in sred.items() if k[0] == lv and nowa(k)) / sum(k[0] == lv and nowa(k) for k in sred), 4) for lv in LV}
    with open(ROOT / "trudnosc.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump({"_opis": "Generuje licz_trudnosc.py (opis metody w nim). Nie edytuj ręcznie.", "zadania": lz}, f, ensure_ascii=False, indent=0)
    for k, s in sorted(sred.items(), key=lambda x: (x[0][0], logit(x[1]))):
        print(f"{k[0][:4]} {50 + 50 * (wzor[k[0]] - logit(s)):4.0f}  {k[1]}{'  (dane CKE)' if k in ef else ''}")


if __name__ == "__main__":
    main()
