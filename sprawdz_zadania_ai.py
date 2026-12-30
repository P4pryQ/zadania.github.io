# -*- coding: utf-8 -*-
"""Sprawdza zadania ułożone przez AI (zadania_ai.json). Uruchom: python sprawdz_zadania_ai.py

Wynik każdego zadania jest tu liczony OD NOWA, inną drogą niż w rozwiązaniu (współrzędne, przegląd wszystkich
możliwości, obliczenia przybliżone), i porównywany z odpowiedzią. W zadaniach zamkniętych pasować musi dokładnie
jedna opcja. Sprawdzane są też równości liczbowe w rozwiązaniach. Nowe zadanie wymaga wpisu w SPRAWDZENIA."""
import json, math, re, sys
from fractions import Fraction as F
from itertools import permutations, product
from pathlib import Path

PLIK = Path(__file__).with_name("zadania_ai.json")
pi, sq = math.pi, math.sqrt
INF = float("inf")

# ---------- LaTeX -> liczba ----------
def grupa(s, i):
    g = 0
    for j in range(i, len(s)):
        g += (s[j] == "{") - (s[j] == "}")
        if not g: return s[i + 1:j], j + 1
    raise ValueError(s)

def na_python(s):
    s = s.replace("{,}", ".").replace("\\left", "").replace("\\right", "").replace("\\,", "").replace("\\ ", "")
    s = re.sub(r"(\d*)\.\((\d+)\)", lambda m: f"({m[1]}+{int(m[2])}/{10**len(m[2])-1})", s)
    s = re.sub(r"\^\{\\circ\s*\}", "*(pi/180)", s)
    out, i = "", 0
    while i < len(s):
        if s.startswith("\\frac", i):
            a, i = grupa(s, i + 5); b, i = grupa(s, i); out += f"(({na_python(a)})/({na_python(b)}))"
        elif s.startswith("\\sqrt", i):
            a, i = grupa(s, i + 5); out += f"sqrt({na_python(a)})"
        elif s[i] == "^":
            if s[i + 1] == "{": a, i = grupa(s, i + 1)
            else: a, i = s[i + 1], i + 2
            out += f"**({na_python(a)})"
        else:
            out += s[i]; i += 1
    s = out.replace("\\cdot", "*").replace("\\pi", "pi").replace("\\sin", "sin").replace("\\infty", "inf").replace("\\%", "/100")
    s = re.sub(r"\|([^|]+)\|", r"abs(\1)", s)
    s = re.sub(r"(sin)\s*(\([^()]*\*\(pi/180\)\)|\d+\*\(pi/180\))", r"sin(\2)", s)
    s = s.replace(" ", "")
    s = re.sub(r"(?<=[\d)])(?=sqrt|pi|sin|abs|\()", "*", s)
    s = re.sub(r"(?<=\bpi)(?=[\d(]|sqrt)", "*", s)
    s = re.sub(r"(?<=\))(?=\d)", "*", s)
    s = re.sub(r"(?<![\w.])0+(?=\d)", "", s)
    if re.sub(r"sqrt|sin|abs|pi|inf|[\d.+\-*/()]", "", s) or not s: raise ValueError(s)
    return s

def liczba(tex):
    return float(eval(na_python(tex.strip().strip("$")), {"__builtins__": {}}, dict(sqrt=sq, sin=math.sin, abs=abs, pi=pi, inf=INF)))

def rowne(a, b):
    return a == b or (math.isfinite(a) and math.isfinite(b) and abs(a - b) <= 1e-6 * max(1, abs(a), abs(b)))

def liczby_odp(ans):
    """„$x=7$; $9{,}5$” -> [7, 9.5]"""
    return [liczba(cz.split("=")[-1]) for cz in re.findall(r"\$([^$]+)\$", ans)]

# ---------- narzędzia ----------
def bis(f, a, b):
    fa = f(a)
    for _ in range(200):
        m = (a + b) / 2
        if (f(m) > 0) == (fa > 0): a = m
        else: b = m
    return (a + b) / 2
def maks(f, a, b):
    for _ in range(300):
        c, d = a + (b - a) / 3, b - (b - a) / 3
        if f(c) < f(d): a = c
        else: b = d
    return (a + b) / 2
def odl(p, q): return math.dist(p, q)
def pole3(a, b, c):
    u = [y - x for x, y in zip(a, b)]; v = [y - x for x, y in zip(a, c)]
    w = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
    return sq(sum(x * x for x in w)) / 2
def med(l):
    l = sorted(l); n = len(l); return (l[(n - 1) // 2] + l[n // 2]) / 2
def war(l):
    return sum(x * x for x in l) / len(l) - (sum(l) / len(l)) ** 2
def wyraz(S, n): return S(n) - (S(n - 1) if n > 1 else 0)
def ile(a, b, war_): return sum(1 for n in range(a, b) if war_(str(n)))
def mnoz(p, q):
    w = [0] * (len(p) + len(q) - 1)
    for i, x in enumerate(p):
        for j, y in enumerate(q): w[i + j] += x * y
    return w
def wart(p, x): return sum(c * x ** i for i, c in enumerate(p))

def cieciwa_rownolegla():
    # okrąg x²+y²=169: na jakich wysokościach y cięciwy poziome mają długości 10 i 24 (po dwóch stronach środka)
    dl = lambda y: 2 * sq(max(0, 169 - y * y))
    return bis(lambda y: dl(y) - 10, 0, 13) + bis(lambda y: dl(y) - 24, 0, 13)
def cieciwy():
    # P=(0,0), A=(-6,0), B=(4,0), C w odległości 3 od P (dowolny kierunek) -> okrąg przez A, B, C -> drugi punkt D
    w = []
    for kat in (0.7, 1.3, 2.1):
        c = (3 * math.cos(kat), 3 * math.sin(kat)); x0 = -1.0
        y0 = bis(lambda y: odl((x0, y), (4, 0)) - odl((x0, y), c), -500, 500)
        k = (math.cos(kat), math.sin(kat)); t = 2 * (x0 * k[0] + y0 * k[1]) - 3   # suma pierwiastków
        w.append(abs(3 - t))
    assert max(w) - min(w) < 1e-6, w
    return w[0]
def trojkat_11_13_20():
    x = (11**2 + 20**2 - 13**2) / (2 * 11); y = sq(20**2 - x * x)
    assert x > 11 and rowne(odl((x, y), (11, 0)), 13); return y
def rownoramienny():
    for i in range(1, 2):
        kat = bis(lambda a: 10 * math.sin(a) - 6, pi / 2, pi)      # kąt rozwarty między ramionami
        return odl((10, 0), (10 * math.cos(kat), 10 * math.sin(kat)))
def trapez_prostokatny():
    # okrąg x²+y²=16, podstawy y=±4, krótsze ramię x=-4; górna podstawa 6 -> punkt (2,4); styczna do okręgu -> punkt dolny
    f = lambda x: abs(2 * -4 - 4 * x) / odl((2, 4), (x, -4)) - 4   # odległość (0,0) od prostej przez (2,4) i (x,-4)
    x = bis(f, 5, 100); return (6 + x + 4) / 2 * 8
def trapez_rowno():
    # podstawy a>b, ramię 10, pole 80, odległość środka okręgu od ramienia = h/2
    w = []
    for h in [i / 1000 for i in range(1000, 10000)]:
        d = sq(100 - h * h); s = 160 / h                          # (a-b)/2 = d, a+b = s
        a, b = s / 2 + d, s / 2 - d
        if b > 0 and abs(abs(a / 2 * h / 2 + b / 2 * h / 2) / 10 - h / 2) < 1e-9: w += [a, b]
    assert len(w) == 2, w; return w
def przekroj_ostroslupa():
    A, B, C, D, W = (-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0), (0, 0, 12)
    M = tuple((x + y) / 2 for x, y in zip(W, C))
    # płaszczyzna przez A, B, M: y = -3 + k z; punkt przecięcia z krawędzią SD
    k = (M[1] + 3) / M[2]
    pkt = lambda t: tuple(d + t * (s - d) for d, s in zip(D, W))
    N = pkt(bis(lambda t: pkt(t)[1] + 3 - k * pkt(t)[2], 0, 1))
    return pole3(A, B, M) + pole3(A, M, N)
def gran(f, x0, strona):
    a, b = f(x0 + strona * 1e-5), f(x0 + strona * 1e-6)
    return math.copysign(INF, b) if abs(b) > 1e4 and abs(b) > 5 * abs(a) else round(b, 3)
def permut(n, wszystkie=None):
    return sum(1 for p in permutations(range(n)) if wszystkie(p))
def n_ksiazek():
    for n in range(3, 9):
        d = permut(n, lambda p: p.index(1) == p.index(0) + 1 and p.index(2) == p.index(1) + 1)
        if math.factorial(n) == 30 * d: return n
def bayes(h): # [(p hipotezy, p zdarzenia)], pierwsza to szukana
    return h[0][0] * h[0][1] / sum(a * b for a, b in h)
def prostop(p1, p2, p3): return sq(p1 * p2 * p3)
def trojkat_D():
    a = bis(lambda a: odl((a / 3, 0), (0, a)) - 2 * sq(10), 0, 100); return odl((a, 0), (0, a))
def stozek():
    r = pi * 10 / (2 * pi); return pi * r * r * sq(100 - r * r) / 3
def dowod_trapez():
    # losowe a>b: okrąg wpisany istnieje, gdy odległość środka od ramienia = h/2; wtedy h = sqrt(ab)
    for a, b in ((5, 2), (9, 4), (7.3, 1.1)):
        f = lambda h: (a + b) * h / 4 / odl((a / 2, 0), (b / 2, h)) - h / 2
        if not rowne(bis(f, 1e-6, 50), sq(a * b)): return False
    return True
def dowod_kwadraty():
    g = [i / 20 for i in range(-100, 101)]
    return [(a, b) for a in g for b in g if abs(a*a + b*b + 5 - 2*a - 4*b) < 1e-9] == [(1, 2)]
def dowod_szesciany():
    g = [F(i, 7) for i in range(1, 60)]
    return all((a**3 + a*a*b == b**3 + a*b*b) == (a == b) for a in g for b in g)

def opt_graniastoslup():
    P = lambda x: 2 * x * x + 4 * x * (40 - 8 * x) / 4
    assert all(rowne(P(x), -6 * x * x + 40 * x) for x in (.5, 1, 2, 4.9)); return [maks(P, 0, 5)]
def opt_walec():
    P = lambda r: 2 * pi * r * (24 - 4 * r) / 2
    assert all(rowne(P(x), -4 * pi * x * x + 24 * pi * x) for x in (.5, 1, 2, 5.9)); return [maks(P, 0, 6)]
def okres():
    f = lambda x: 2 * math.cos(x / 3)
    for k in (2/3, 1, 2, 3, 4, 5, 6):
        if all(abs(f(x / 10) - f(x / 10 + k * pi)) < 1e-9 for x in range(200)): return k * pi
def malejaca(a, b):
    f = lambda x: x**4 - 8 * x * x + 3; b = min(b, 50); n = 2000
    v = [f(a + (b - a) * i / n) for i in range(n + 1)]; return all(x > y for x, y in zip(v, v[1:]))
def zbior():
    v = [3 * math.sin(2 * x / 1000) - 1 for x in range(7000)]; return round(min(v), 3), round(max(v), 3)
def bez_powt_sasiad(s): return all(a != b for a, b in zip(s, s[1:]))
def kwadrat(a, c):
    """Wierzchołki A, B, C, D kwadratu o przekątnej AC"""
    s = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2); u = (a[0] - s[0], a[1] - s[1])
    return [a, (s[0] - u[1], s[1] + u[0]), c, (s[0] + u[1], s[1] - u[0])]
def na_okregu(punkty, s, r2): return all(rowne(odl(p, s) ** 2, r2) for p in punkty)
def okrag_z(tex):
    """„$(x+1)^{2}+(y-5)^{2}=25$” -> ((-1, 5), 25)"""
    m = re.fullmatch(r"\$\(x([+-]\d+)\)\^\{2\}\+\(y([+-]\d+)\)\^\{2\}=(\d+)\$", tex); return (-int(m[1]), -int(m[2])), int(m[3])
def trojkat(a, b, c): return 2 * max(a, b, c) < a + b + c
def prost_wys(alfa):
    """Trójkąt prostokątny o kącie alfa (w stopniach) przy A: A, B, C oraz spodek D wysokości z C"""
    x = math.radians(alfa); a, b, c = (math.cos(x), 0), (0, math.sin(x)), (0, 0)
    u = (b[0] - a[0], b[1] - a[1]); t = -(a[0] * u[0] + a[1] * u[1]) / (u[0] ** 2 + u[1] ** 2)
    return a, b, c, (a[0] + t * u[0], a[1] + t * u[1])
def talesa(a, b):
    """Punkty C, z których odcinek AB widać pod kątem prostym (szukane na półprostych z A)"""
    w = []
    for k in (0.3, 0.6, 0.9, 1.2):
        u = (b[0] - a[0], b[1] - a[1]); e = (u[0] * math.cos(k) - u[1] * math.sin(k), u[0] * math.sin(k) + u[1] * math.cos(k))
        t = (u[0] * e[0] + u[1] * e[1]) / (e[0] ** 2 + e[1] ** 2); c = (a[0] + t * e[0], a[1] + t * e[1])
        assert abs((a[0] - c[0]) * (b[0] - c[0]) + (a[1] - c[1]) * (b[1] - c[1])) < 1e-6; w.append(c)
    return w
def kat(p, w, q):
    """Miara kąta PWQ w radianach"""
    u = [x - y for x, y in zip(p, w)]; v = [x - y for x, y in zip(q, w)]
    return math.acos(sum(x * y for x, y in zip(u, v)) / math.hypot(*u) / math.hypot(*v))
f3 = lambda x: x**3 - 3 * x * x - 9 * x + 5
fw = lambda x: x / (x * x + 4)
W43 = lambda x: (x**3 - 2) - x * (x * x + x)

# id: (fragmenty treści, które muszą się zgadzać z obliczeniem, obliczenie)
# wynik: lista liczb | funkcja(opcja_tex)->bool dla opcji nieliczbowych | True/False dla dowodów | napis dla P/F
def zmiany(p, a=-20, b=20, n=8001):
    """Miejsca, w których funkcja wielomianowa (współczynniki od x^0) zmienia kierunek – z samych wartości, bez pochodnej."""
    x = [a + (b - a) * i / (n - 1) for i in range(n)]; y = [wart(p, v) for v in x]
    return [x[i] for i in range(1, n - 1) if (y[i] - y[i - 1]) * (y[i + 1] - y[i]) < 0]
def bez_ekstremum(o):
    return {"$f(x)=x^{3}-12x$": [0, -12, 0, 1], "$f(x)=x^{3}+x^{2}+x$": [0, 1, 1, 1], "$f(x)=x^{4}+2x^{2}$": [0, 0, 2, 0, 1], "$f(x)=x^{3}+x^{2}-x$": [0, -1, 1, 1]}[o]
def m_bez_ekstremum():
    m = [i / 2 for i in range(-30, 31) if not zmiany([-5, 12, i / 2, 1], -15.003, 15.004, 6001)]
    return f"$m\\in [{m[0]:.0f},{m[-1]:.0f}]$" if len(m) == 2 * (m[-1] - m[0]) + 1 else "?"
def szczyt(podst, k):
    """Wierzchołek S jednakowo odległy (o k) od wierzchołków podstawy: środek okręgu z układu równań, potem wysokość."""
    (x1, y1), (x2, y2), (x3, y3) = podst[:3]
    a, b, e = 2 * (x2 - x1), 2 * (y2 - y1), x2**2 + y2**2 - x1**2 - y1**2
    c, d, f = 2 * (x3 - x1), 2 * (y3 - y1), x3**2 + y3**2 - x1**2 - y1**2
    w = a * d - b * c; x, y = (e * d - b * f) / w, (a * f - e * c) / w
    return x, y, bis(lambda h: odl((x, y, h), (x1, y1, 0)) - k, 0, k)
def obj_rownych(podst, k): return pole3(*[(*p, 0) for p in podst]) * szczyt(podst, k)[2] / 3
def spodek_od_krawedzi():
    x, y, h = szczyt([(0, 0), (12, 0), (12, 16)], 26)
    return min(odl((x, y, 0), (x * t / 50000, y * t / 50000, h * t / 50000)) for t in range(50001))
def cos_scian(a, h):
    """cosinus kąta między ścianami BCS i CDS ostrosłupa prawidłowego: rzuty B i D prostopadle do krawędzi CS"""
    C, S, B, D = (0, 0, 0), (-a / 2, -a / 2, h), (0, -a, 0), (-a, 0, 0)
    def rz(p):
        t = sum(p[i] * S[i] for i in range(3)) / sum(v * v for v in S); return [p[i] - t * S[i] for i in range(3)]
    u, v = rz(B), rz(D); return sum(p * q for p, q in zip(u, v)) / (math.hypot(*u) * math.hypot(*v))
def zdarzenia(war_, n=120):
    """Wszystkie rozkłady (A bez B, B bez A, A i B) w ułamkach o mianowniku n spełniające warunek."""
    return [(F(i, n), F(j, n), F(k, n)) for i in range(n + 1) for j in range(n + 1 - i) for k in range(n + 1 - i - j) if war_(i, j, k)]
def warunkowe_min():
    w = zdarzenia(lambda i, j, k: i + k == 84 and j + k == 96); return len(w) > 1 and min(k / (j + k) for i, j, k in w) == F(5, 8)
def dwusieczna(a, b, kat_):
    """Długość dwusiecznej: przecięcie półprostej pod kątem kat_/2 z bokiem łączącym końce ramion a i b."""
    X, Y = (a, 0), (b * math.cos(kat_), b * math.sin(kat_)); u = (math.cos(kat_ / 2), math.sin(kat_ / 2))
    return bis(lambda t: (Y[0] - X[0]) * (t * u[1] - X[1]) - (Y[1] - X[1]) * (t * u[0] - X[0]), 0, a + b)
def proste_pole(p, pole):
    """Punkty przecięcia z osią Ox (przegląd), dla których trójkąt z osiami ma dane pole -> równania „y=ax+b”."""
    f = lambda s: s * p[1] * s / (s - p[0]) / 2 - pole
    x = [p[0] + i / 1000 + 0.0005 for i in range(60000)]; r = [bis(f, a, b) for a, b in zip(x, x[1:]) if f(a) * f(b) < 0]
    m = maks(lambda s: -f(s), p[0] + .1, 60)
    if not r and abs(f(m)) < 1e-6: r = [m]
    return sorted(((-(s * p[1] / (s - p[0])) / s, s * p[1] / (s - p[0])) for s in r), reverse=True)
def pasuje_proste(tex, p, pole):
    w = [[liczba(v) for v in re.fullmatch(r"y=(.+)x\+(\d+)", r).groups()] for r in re.findall(r"\$([^$]+)\$", tex)]
    o = proste_pole(p, pole); return len(o) == len(w) and all(abs(a - b) < 1e-3 for x, y in zip(o, w) for a, b in zip(x, y))
def r_wpisany(A, B, C):
    """Odległość od boku AB punktu równo odległego od wszystkich boków (przecięcie dwusiecznych z kątów)."""
    a, b = kat(B, A, C) / 2, kat(A, B, C) / 2; c = odl(A, B); x = bis(lambda x: x * math.tan(a) - (c - x) * math.tan(b), 0, c); return x * math.tan(a)
def rozw_lin(m, a, b): return "R" if a(m) == b(m) == 0 else None if a(m) == 0 else F(b(m), a(m))
def m_dodatnie():
    m = [F(i, 10) for i in range(-200, 201)]; g = [x for x in m if isinstance(r := rozw_lin(x, lambda m: m * m - 4, lambda m: 2 * m + 4), F) and r > 0]
    return "$m\\in (2,+\\infty )$" if g == [x for x in m if x > 2] else "?"
def pierw_wym(p, n=40): return sorted({F(a, b) for b in range(1, n) for a in range(-n * 3, n * 3) if wart(p, F(a, b)) == 0})
def zera(p): return [bis(lambda x: wart(p, x), i / 100 + .003, i / 100 + .013) for i in range(-1000, 1000) if wart(p, i / 100 + .003) * wart(p, i / 100 + .013) < 0]
def kat_foremny(n):
    p = [(math.cos(2 * pi * i / n), math.sin(2 * pi * i / n)) for i in range(3)]; return math.degrees(kat(*p))

SPRAWDZENIA = {
 "ai-p-01": (["|AP|=6", "|PB|=4", "|CP|=3"], lambda: [cieciwy()]),
 "ai-p-02": (["|AP|=2", "|PB|=8"], lambda: [2 * bis(lambda y: odl((2, y), (5, 0)) - 5, 0, 9)]),
 "ai-p-03": (["$13$", "$10$ i $24$", "między"], lambda: [cieciwa_rownolegla()]),
 "ai-p-04": (["$8$", "120^"], lambda: [abs(8 * math.sin(math.radians(120)))]),
 "ai-p-05": (["|AB|=11", "|BC|=13", "|AC|=20", "wierzchołka $C$"], lambda: [trojkat_11_13_20()]),
 "ai-p-06": (["$10$", "$6$", "rozwartokątnego"], lambda: [rownoramienny()]),
 "ai-p-07": ([r"(1,\ 3,\ x,\ x+4,\ 15,\ 20)", "$9$"], lambda: next([x, F(43 + 2 * x, 6)] for x in range(4, 11) if med([1, 3, x, x + 4, 15, 20]) == 9)),
 "ai-p-08": ([r"(2,\ 5,\ 2x-1,\ 14,\ 20)", "$9$"], lambda: [x for x in range(-20, 30) if 5 < 2*x-1 < 14 and med([2, 5, 2*x-1, 14, 20]) == 9]),
 "ai-p-09": (["równy $3$", "$17$", "Ośmio"], lambda: next([r, 3 + 7 * r] for r in range(1, 50) if med([3 + i * r for i in range(8)]) == 17)),
 "ai-p-10": (["2n^{2}-3n", "Piąty"], lambda: [wyraz(lambda n: 2*n*n - 3*n, 5)]),
 "ai-p-11": (["3^{n}-1", "Pierwszy wyraz ciągu $(a_{n})$ jest równy $2$", "Trzeci wyraz ciągu $(a_{n})$ jest równy $26$"],
             lambda: ", ".join("P" if wyraz(lambda n: 3**n - 1, k) == w else "F" for k, w in ((1, 2), (3, 26)))),
 "ai-p-12": (["n^{2}+5n"], lambda: "$a_{n}=2n+4$" if all(wyraz(lambda n: n*n + 5*n, n) == 2*n + 4 for n in range(1, 60)) else "?"),
 "ai-p-13": (["trzycyfrowych", "dokładnie jeden"], lambda: [ile(100, 1000, lambda s: s.count("0") == 1)]),
 "ai-p-14": (["czterocyfrowych parzystych"], lambda: [ile(1000, 10000, lambda s: s.count("0") == 1 and int(s) % 2 == 0)]),
 "ai-p-15": (["czterocyfrowych podzielnych przez $5$"], lambda: [ile(1000, 10000, lambda s: s.count("0") == 1 and int(s) % 5 == 0)]),
 "ai-p-16": (["x=6", "y=20", "x=15"], lambda: [20 / (15 / 6)]),
 "ai-p-17": (["Sześć", "$12$", "osiem"], lambda: [12 - 1 / (8 * F(1, 72))]),
 "ai-p-18": (["$80$", "$3$ godzin", "$36$ minut"], lambda: [bis(lambda v: 240 / (80 + v) * 60 - 144, 0, 500)]),
 "ai-p-19": (["$18$"], lambda: [(lambda a: odl((a, 0), (0, a)))(bis(lambda a: a * a / 2 - 18, 0, 99))]),
 "ai-p-20": ([r"20+10\sqrt{2}"], lambda: [(lambda a: a * a / 2)(bis(lambda a: 2 * a + odl((a, 0), (0, a)) - 20 - 10 * sq(2), 0, 99))]),
 "ai-p-21": ([r"\frac{1}{3}|AB|", r"2\sqrt{10}", "$BC$"], lambda: [trojkat_D()]),
 "ai-p-22": (["$2$, $4$, $6$, $8$"], lambda: [war([2, 4, 6, 8])]),
 "ai-p-23": (["$1$, $5$, $5$, $9$"], lambda: [sq(war([1, 5, 5, 9]))]),
 "ai-p-24": (["$2$, $4$, $4$, $4$, $5$, $5$, $7$, $x$", "równa $5$"], lambda: next([x, sq(war([2, 4, 4, 4, 5, 5, 7, x]))] for x in range(99) if 31 + x == 40)),
 "ai-p-25": (["Pięć", "obok siebie"], lambda: [permut(5, lambda p: abs(p.index(0) - p.index(1)) == 1)]),
 "ai-p-26": (["Sześć", "na początku albo na końcu"], lambda: [permut(6, lambda p: p[0] == 0 or p[5] == 0)]),
 "ai-p-27": (["trzycyfrowych", "sąsiednie cyfry są różne"], lambda: [ile(100, 1000, bez_powt_sasiad)]),
 "ai-p-28": (["Pięć", "czterech", "Pierwsze pole jest czerwone"], lambda: [sum(1 for k in product("czny", repeat=5) if k[0] == "c" and bez_powt_sasiad(k))]),
 "ai-p-29": ([r"6\pi", "walca"], lambda: [(lambda r: pi * r * r * 6 * pi)(bis(lambda r: 2 * pi * r - 6 * pi, 0, 99))]),
 "ai-p-30": (["półkolem o promieniu $10$"], lambda: [stozek()]),
 "ai-p-31": (["1:2:3", "$198$"], lambda: [next(6 * x**3 for x in [F(i, 4) for i in range(1, 99)] if 2 * (2*x*x + 3*x*x + 6*x*x) == 198)]),
 "ai-p-32": (["$6$, $10$ i $15$"], lambda: [prostop(6, 10, 15)]),
 "ai-p-33": (["czworokątne", "$40$"], opt_graniastoslup),
 "ai-p-34": (["obwód równy $24$", "bocznej"], opt_walec),
 "ai-p-35": ([r"|\sqrt{7}-3|-|2-\sqrt{7}|"], lambda: [abs(sq(7) - 3) - abs(2 - sq(7))]),
 "ai-p-36": ([r"\left|3-|2-9|\right|"], lambda: [abs(3 - abs(2 - 9))]),
 "ai-p-37": (["Liczbę $0{,}25$", "liczbą $0{,}3$", "względny"], lambda: [abs(F(1, 4) - F(3, 10)) / F(1, 4)]),
 "ai-p-38": ([r"\frac{5}{6}", "$0{,}83$", "bezwzględny"], lambda: [abs(F(5, 6) - F(83, 100))]),
 "ai-p-39": ([r"0{,}(6)+\frac{1}{12}"], lambda: [F(6, 9) + F(1, 12)]),
 "ai-p-40": ([r"\left(\frac{1}{2}+\frac{1}{3}\right)^{-2}"], lambda: [1 / (F(1, 2) + F(1, 3)) ** 2]),
 "ai-p-41": (["$64$", "kwadrat"], lambda: [pi * (sq(64) / 2) ** 2]),
 "ai-p-42": (["$10$", "styczna"], lambda: [pi * (odl((0, 0), (5, 7)) ** 2 - 7 ** 2)]),
 "ai-p-43": (["x^{3}-2", "x^{2}+x", r"W(x)-x\cdot V(x)"], lambda: (lambda o: all(rowne(W43(x), eval(re.sub(r"(?<=\d)x", "*x", re.sub(r"\^\{(\d)\}", r"**\1", o.strip("$"))), {"x": x})) for x in (-2, -1, 1, 2, 3)))),
 "ai-p-44": (["(x-2)^{2}", "2x+1", "$b$"], lambda: [mnoz(mnoz([-2, 1], [-2, 1]), [1, 2])[2]]),
 "ai-p-45": (["Liczba $2$", "2x^{3}+kx^{2}-5x+6"], lambda: [k for k in range(-99, 99) if wart([6, -5, k, 2], 2) == 0]),
 "ai-p-46": (["Liczba $3$", "x^{3}-2x^{2}+mx+6"], lambda: next([m] + [x for x in range(-50, 50) if x != 3 and wart([6, m, -2, 1], x) == 0] for m in range(-99, 99) if wart([6, m, -2, 1], 3) == 0)),
 "ai-p-47": ([r"4\cdot (-1)^{n}+7", "dziewięciu"], lambda: [sum(4 * (-1)**n + 7 for n in range(1, 10))]),
 "ai-p-48": ([r"5\cdot (-1)^{n+1}-2", "arytmetyczny", "dwunastu", "$-24$"], lambda: (lambda a: ", ".join("P" if x else "F" for x in (len({y - x for x, y in zip(a, a[1:])}) == 1, sum(a) == -24)))([5 * (-1)**(n + 1) - 2 for n in range(1, 13)])),
 "ai-p-49": (["$1$, $2$, $4$, $6$, $9$", "pięciocyfrowe", "parzystych"], lambda: [ile(10000, 100000, lambda s: sorted(s) == list("12469") and int(s) % 2 == 0)]),
 "ai-p-50": (["$(3,0)$", "$(0,6)$"], lambda: [math.tan(math.atan2(6, -3))]),
 "ai-p-51": (["(-1,2)", "(3,8)", "f(5)"], lambda: [math.tan(math.atan2(8 - 2, 3 + 1)), F(2 * (3 - 5) + 8 * (5 + 1), 3 + 1)]),
 "ai-p-52": (["(1,-2)", "(7,6)", "osi $Ox$"], lambda: "$(x-4)^{2}+(y+2)^{2}=25$" if na_okregu([(x, -y) for x, y in kwadrat((1, -2), (7, 6))], (4, -2), 25) else "?"),
 "ai-p-53": (["(-2,1)", "(4,9)", "względem punktu $(0,0)$"], lambda: (lambda o: na_okregu([(-x, -y) for x, y in kwadrat((-2, 1), (4, 9))], *okrag_z(o)))),
 "ai-p-54": (["(-1,3)", "(5,1)"], lambda: (lambda k: [odl(k[0], k[1]) * odl(k[1], k[2]), odl(k[0], ((k[1][0] + k[3][0]) / 2, (k[1][1] + k[3][1]) / 2))])(kwadrat((-1, 3), (5, 1)))),
 "ai-p-55": (["7(x-2)-x^{2}(x-2)=0", "Jednym z rozwiązań"], lambda: (lambda o: wart([-14, 7, 2, -1], liczba(o)) == 0)),
 "ai-p-56": (["x^{2}(x+3)-4(x+3)=0", "nie jest"], lambda: (lambda o: wart([-12, -4, 3, 1], liczba(o)) != 0)),
 "ai-p-57": (["x^{2}(x-4)=9(x-4)"], lambda: [x for x in range(-60, 60) if wart([36, -9, -4, 1], x) == 0]),
 "ai-p-58": (["$6$ i $14$", "Bok"], lambda: (lambda o: abs((3**2 + 7**2 - liczba(o)**2) / (2 * 3 * 7)) < 1)),
 "ai-p-60": (["$4$", "$9$", "równoramiennym", "Obwód"], lambda: [4 + 9 + x for x in (4, 9) if trojkat(4, 9, x)]),
 "ai-p-61": ([r"|CD|^{2}=|AD|\cdot |DB|", "spodkiem wysokości"], lambda: all(rowne(odl(c, d)**2, odl(a, d) * odl(d, b)) for a, b, c, d in map(prost_wys, range(5, 90, 5)))),
 "ai-p-62": ([r"|\angle CAB|=60^{\circ}", "środkiem odcinka $AE$"], lambda: (lambda a, b, c, d: rowne(odl(a, d), odl(a, b) / 4))(*prost_wys(60))),
 "ai-p-63": ([r"|\angle CAB|=30^{\circ}", r"|CD|=\frac{\sqrt{3}}{4}\cdot |AB|"], lambda: (lambda a, b, c, d: rowne(odl(c, d), sq(3) / 4 * odl(a, b)))(*prost_wys(30))),
 "ai-p-64": (["A=(10,0)", "B=(0,5)", "C=(0,0)"], lambda: "$D=(2,4)$, $|CD|=2\\sqrt{5}$" if rowne(10 * 4, 5 * (10 - 2)) and 2 * 10 == 4 * 5 and rowne(10 * 5 / odl((10, 0), (0, 5)), 2 * sq(5)) else "?"),
 "ai-p-65": (["D=(4,2)", "$A$ leży na osi $Ox$", "$B$ – na osi $Oy$"], lambda: (lambda a, b: f"$A=({a},0)$, $B=(0,{b})$, $|AB|=5\\sqrt{{5}}$" if rowne(odl((a, 0), (0, b)), 5 * sq(5)) else "?")(*next((a, b) for a in range(1, 60) for b in range(1, 60) if 4 * b + 2 * a == a * b and 4 * a == 2 * b))),
 "ai-p-66": (["(14,-3)", "(-8,11)", "wierzchołku $C$"], lambda: (lambda o: (lambda s: all(rowne(odl(s, p), odl(s, (14, -3))) for p in talesa((14, -3), (-8, 11))))(tuple(map(int, o.strip("$()").split(",")))))),
 "ai-p-67": (["(-3,2)", "(5,-4)", "Promień"], lambda: [(lambda c: odl((-3, 2), c) * odl((5, -4), c) * odl((-3, 2), (5, -4)) / (4 * abs((c[0] + 3) * (-6) - (c[1] - 2) * 8) / 2))(talesa((-3, 2), (5, -4))[2])]),
 "ai-p-68": (["(-2,1)", "(4,1)", "(4,9)"], lambda: next(f"$S=({x},{y})$, $R={round(odl((x, y), (4, 1)))}$" for x in range(-20, 21) for y in range(-20, 21) if rowne(odl((x, y), (-2, 1)), odl((x, y), (4, 1))) and rowne(odl((x, y), (4, 9)), odl((x, y), (4, 1))))),
 "ai-p-69": ([r"\frac{n^{2}+n}{2}", "suma"], lambda: all(math.isqrt(s)**2 == s for n in range(1, 500) for s in [(n*n + n) // 2 + ((n + 1)**2 + n + 1) // 2])),
 "ai-p-70": (["2n-1", "powiększony o $1$"], lambda: all(math.isqrt(s)**2 == s for n in range(1, 500) for s in [(2*n - 1) * (2*(n + 1) - 1) + 1])),
 "ai-p-71": ([r"\frac{1}{a}+\frac{1}{b}=1", "(a-1)(b-1)=1"], lambda: all((a - 1) * (1 / (1 - 1 / a) - 1) == 1 for a in (F(i, 7) for i in range(-60, 61)) if a not in (0, 1))),
 "ai-p-72": (["a+b+c=0", "=-3"], lambda: all((a + b) / c + (b + c) / a + (c + a) / b == -3 for i in range(-20, 21) for j in range(-20, 21) if i and j and i + j for a, b, c in [(F(i, 3), F(j, 3), F(-i - j, 3))])),
 "ai-p-73": (["dwucyfrowych", "bez zwracania", "mniejsza od $25$"], lambda: [F(sum(1 for a, b in permutations(range(10, 100), 2) if a + b < 25), 90 * 89)]),
 "ai-p-74": ([r"|\angle BOD|=136^{\circ}", "$BCD$", "tym samym łuku"], lambda: [kat(*[(math.cos(math.radians(x)), math.sin(math.radians(x))) for x in (0, 50, 136)])]),
 "ai-p-75": (["długości $4$", r"4\sqrt{2}", "$ASC$"], lambda: [kat((-2, -2, 0), (0, 0, sq(32 - 8)), (2, 2, 0))]),
 "ai-p-76": (["|AB|=4", "|AD|=3", "długości $5$", "$BSD$"], lambda: [kat((4, 3, 0), (0, 0, 5), (0, 0, 0))]),
 "ai-r-01": (["x^{3}-3x^{2}-9x+5"], lambda: [f3(maks(f3, -3, 1)), f3(maks(lambda x: -f3(x), 1, 6))]),
 "ai-r-02": (["x^{4}-8x^{2}+3", "malejąca"], lambda: (lambda o: malejaca(*[liczba(x) for x in re.split(",", o.strip("$").replace("[", "").replace("]", "").rstrip(") "))]))),
 "ai-r-03": ([r"\frac{x}{x^{2}+4}", "[0,4]"], lambda: [fw(maks(fw, 0, 4)), min(fw(i / 1000) for i in range(4001))]),
 "ai-r-04": (["równoramiennego", r"\sqrt{ab}"], dowod_trapez),
 "ai-r-05": (["prostokątny", "$4$", "Krótsza", "$6$"], lambda: [trapez_prostokatny()]),
 "ai-r-06": (["$80$", "$10$"], trapez_rowno),
 "ai-r-07": ([r"x\to 2^{-}", r"\frac{x^{2}-4}{|x-2|}"], lambda: [gran(lambda x: (x*x - 4) / abs(x - 2), 2, -1)]),
 "ai-r-08": ([r"x\to 1^{+}", r"\frac{x^{2}-3}{x^{2}-1}"], lambda: [gran(lambda x: (x*x - 3) / (x*x - 1), 1, 1)]),
 "ai-r-09": ([r"x\to -1^{+}", r"\frac{x^{2}+3x+2}{(x+1)^{2}}"], lambda: [gran(lambda x: (x*x + 3*x + 2) / (x + 1)**2, -1, 1)]),
 "ai-r-10": ([r"3\sin (2x)-1"], lambda: (lambda o: tuple(liczba(x) for x in o.strip("$[]").split(",")) == zbior())),
 "ai-r-11": ([r"2\cos \left(\frac{x}{3}\right)"], lambda: [okres()]),
 "ai-r-12": ([r"\frac{\pi}{6}", "w prawo", r"[0,2\pi]"], lambda: [i * pi / 600 for i in range(1201) if abs(math.sin(i * pi / 600 - pi / 6)) < 1e-9]),
 "ai-r-13": (["$30$ razy", "trzy tomy", "w kolejności"], lambda: [n_ksiazek()]),
 "ai-r-14": (["a^{2}+b^{2}+5=2a+4b"], dowod_kwadraty),
 "ai-r-15": (["a^{3}+a^{2}b=b^{3}+ab^{2}"], dowod_szesciany),
 "ai-r-16": ([r"60\%", r"40\%", r"2\%", r"5\%", "maszyna $B$."], lambda: [bayes([(F(40, 100), F(5, 100)), (F(60, 100), F(2, 100))])]),
 "ai-r-17": (["$3$ kule białe i $2$ czarne", "$1$ biała i $4$ czarne", "z pierwszej urny."], lambda: [bayes([(F(2, 6), F(3, 5)), (F(4, 6), F(1, 5))])]),
 "ai-r-18": (["$6$", "środkiem krawędzi $BF$", "$A$, $C$ i $M$"], lambda: [pole3((0, 0, 0), (6, 6, 0), (6, 0, 3))]),
 "ai-r-19": (["$6$", "$12$", "środek krawędzi bocznej $SC$"], lambda: [przekroj_ostroslupa()]),
 "ai-p-77": (["156^"], lambda: [n for n in range(3, 200) if rowne(kat_foremny(n), 156)]),
 "ai-p-78": (["cztery razy większy"], lambda: [n for n in range(3, 200) if rowne(kat_foremny(n), 4 * (180 - kat_foremny(n)))]),
 "ai-p-79": (["$2n$", "6^"], lambda: [n for n in range(3, 200) if rowne(kat_foremny(2 * n) - kat_foremny(n), 6)]),
 "ai-r-20": (["nie ma funkcja"], lambda: (lambda o: not zmiany(bez_ekstremum(o)))),
 "ai-r-21": (["x^{3}+mx^{2}+12x-5"], m_bez_ekstremum),
 "ai-r-22": (["3x^{4}-8x^{3}+6x^{2}+2"], lambda: (lambda z: [wart([2, 0, 6, -8, 3], round(z[0], 2)), round(z[0], 2)] if len(z) == 1 else [])(zmiany([2, 0, 6, -8, 3], -5.001, 5.002))),
 "ai-r-23": (["$6$ i $8$", "$13$"], lambda: [obj_rownych([(0, 0), (6, 0), (0, 8)], 13)]),
 "ai-r-24": (["$12$ i $16$", "$26$", "krawędzi bocznej $SA$"], lambda: [spodek_od_krawedzi()]),
 "ai-r-25": ([r"6\sqrt{3}", "120^", "$10$"], lambda: [obj_rownych([(-3 * sq(3), 0), (3 * sq(3), 0), (0, bis(lambda h: kat((-3 * sq(3), 0), (0, h), (3 * sq(3), 0)) - 2 * pi / 3, .1, 20))], 10)]),
 "ai-r-26": (["Każda krawędź", "$6$"], lambda: [cos_scian(6, bis(lambda h: odl((3, 3, 0), (0, 0, h)) - 6, 0, 9))]),
 "ai-r-27": (["$6$", r"-\frac{1}{9}"], lambda: [12 * bis(lambda h: cos_scian(6, h) + 1 / 9, .1, 99)]),
 "ai-r-28": ([r"P(A)=\frac{1}{2}", r"P(B)=\frac{2}{5}", r"\frac{7}{10}"], lambda: next([i, k / (j + k)] for i, j, k in zdarzenia(lambda i, j, k: i + k == 60 and j + k == 48 and i + j + k == 84))),
 "ai-r-29": ([r"\frac{5}{6}", r"P(A\setminus B)=\frac{1}{4}", r"P(B\setminus A)=\frac{1}{3}"], lambda: next([i + k, j + k] for i, j, k in zdarzenia(lambda i, j, k: i + j + k == 100 and i == 30 and j == 40))),
 "ai-r-30": ([r"\frac{7}{10}", r"\frac{4}{5}", r"\ge \frac{5}{8}"], warunkowe_min),
 "ai-r-31": (["kąta prostego", r"\frac{ab\sqrt{2}}{a+b}"], lambda: all(rowne(dwusieczna(a, b, pi / 2), a * b * sq(2) / (a + b)) for a in range(1, 9) for b in range(1, 9))),
 "ai-r-32": (["|AB|=12", "|BC|=4", r"\frac{1}{8}"], lambda: [dwusieczna(12, 4, math.acos(1 / 8))]),
 "ai-r-33": (["120^", r"\frac{1}{d}=\frac{1}{a}+\frac{1}{b}"], lambda: all(rowne(1 / dwusieczna(a, b, 2 * pi / 3), 1 / a + 1 / b) for a in range(1, 9) for b in range(1, 9))),
 "ai-r-34": (["(3,4)", "$24$"], lambda: r"$y=-\frac{4}{3}x+8$" if pasuje_proste(r"$y=-\frac{4}{3}x+8$", (3, 4), 24) else "?"),
 "ai-r-35": (["(2,3)", "$16$"], lambda: (lambda o: o if pasuje_proste(o, (2, 3), 16) else "?")(r"$y=-\frac{1}{2}x+4$ lub $y=-\frac{9}{2}x+12$")),
 "ai-r-36": (["$16$", "$10$", "Oblicz pole koła"], lambda: [pi * r_wpisany((0, 0), (16, 0), (8, bis(lambda h: odl((0, 0), (8, h)) - 10, 0, 10))) ** 2]),
 "ai-r-37": (["|AB|=8", "|AC|=5", "60^"], lambda: [r_wpisany((0, 0), (8, 0), (5 * math.cos(pi / 3), 5 * math.sin(pi / 3)))]),
 "ai-r-38": (["$x=2$", "$y=-3$", "(3,1)"], lambda: next([a, b, d] for a in range(-20, 21) for b in range(-20, 21) for d in range(-20, 21) if a * 2 + b and 2 + d == 0 and 3 + d and F(3 * a + b, 3 + d) == 1 and abs((a * 1e9 + b) / (1e9 + d) + 3) < 1e-6)),
 "ai-r-39": ([r"\frac{2}{x}", r"\frac{3x+5}{x+1}"], lambda: next([p, q] for p in range(-9, 10) for q in range(-9, 10) if all(F(3 * x + 5, x + 1) == F(2, x - p) + q for x in range(20, 40)))),
 "ai-r-40": (["(m^{2}-9)", "m^{2}-4m+3", "nie ma rozwiązań"], lambda: [m for m in range(-50, 51) if rozw_lin(m, lambda m: m * m - 9, lambda m: m * m - 4 * m + 3) is None]),
 "ai-r-41": (["(m^{2}-4)", "2m+4", "dodatnią"], m_dodatnie),
 "ai-r-42": (["a(x-1)+b=3x+4"], lambda: next([a, b] for a in range(-20, 21) for b in range(-20, 21) if all(a * (x - 1) + b == 3 * x + 4 for x in range(5)))),
 "ai-r-43": (["6x^{3}-x^{2}-17x+10"], lambda: pierw_wym([10, -17, -1, 6])),
 "ai-r-44": (["2x^{3}-5x^{2}-6x+4"], lambda: (lambda z: [z[1], z[0], z[2]] if len(z) == 3 else z)(zera([4, -6, -5, 2]))),
 "ai-r-45": (["x^{3}+2x^{2}-5x+1"], lambda: pierw_wym([1, -5, 2, 1]) == []),
}

def rownosci(t):
    """Równości liczbowe w rozwiązaniu: każda para policzalnych członów „a=b=c” musi mieć tę samą wartość."""
    ile_, zle = 0, []
    for wz in re.findall(r"\$([^$]+)\$", t["solution"]):
        if re.search(r"[<>]|\\[lg]e\b|\\in\b|\\to\b|:", wz): continue
        g, cz, start = 0, [], 0
        for i, c in enumerate(wz):
            g += (c in "{(") - (c in "})")
            if c == "=" and not g: cz.append(wz[start:i]); start = i + 1
        cz.append(wz[start:])
        v = []
        for c in cz:
            try: v.append(liczba(c))
            except (ValueError, SyntaxError, TypeError, IndexError, NameError, ZeroDivisionError): pass
        if len(v) > 1:
            ile_ += 1
            if any(not rowne(v[0], x) for x in v[1:]): zle.append(wz)
    return ile_, zle

def sprawdz(zad):
    """(lista (id, błąd), liczba sprawdzonych równości)"""
    bledy, wzorow = [], 0
    for t in zad:
        b = lambda s, i=t["id"]: bledy.append((i, s))
        if t["id"] not in SPRAWDZENIA: b("brak niezależnego sprawdzenia w SPRAWDZENIA"); continue
        frag, licz = SPRAWDZENIA[t["id"]]
        for f in frag:
            if f not in t["question"]: b(f"w treści nie ma „{f}”, a z tą daną liczy sprawdzenie")
        w = licz()
        if t["type"] == "abcd":
            if callable(w): ok = [k for k, o in t["options"].items() if w(o)]
            else: ok = [k for k, o in t["options"].items() if len(w) == 1 and rowne(liczba(o), float(w[0]))]
            if ok != [t["answer"]]: b(f"pasują opcje {ok}, a podana odpowiedź to {t['answer']} (obliczone: {w})")
        elif t["type"] == "proof":
            if w is not True: b("sprawdzenie liczbowe dowodzonej własności nie powiodło się")
        elif isinstance(w, str):
            if w != t["answer"]: b(f"obliczone {w}, podane {t['answer']}")
        else:
            odp = t["answer"]
            if odp.startswith(("$P(x)", "$P(r)")): odp = odp.split("; ")[-1]
            o = liczby_odp(odp)
            if len(o) != len(w) or not all(rowne(x, float(y)) for x, y in zip(o, w)): b(f"obliczone {[float(x) for x in w]}, podane {o}")
        n, zle = rownosci(t); wzorow += n
        for z in zle: b(f"nieprawdziwa równość w rozwiązaniu: {z}")
    for i in set(SPRAWDZENIA) - {t["id"] for t in zad}: bledy.append((i, "jest sprawdzenie, nie ma zadania"))
    return bledy, wzorow

def main():
    zad = json.loads(PLIK.read_text(encoding="utf-8"))["zadania"]
    bledy, wzorow = sprawdz(zad)
    for i, x in bledy: print(f"BŁĄD {i}: {x}")
    print(f"Zadań AI: {len(zad)}, sprawdzonych równości w rozwiązaniach: {wzorow}, błędów: {len(bledy)}")
    return 1 if bledy else 0

if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"): sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
