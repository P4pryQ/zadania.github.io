#!/usr/bin/env python3
"""clean_tasks.py – nakłada poprawki z fixes/ na tasks.json i sprawdza jakość danych.

Wejście:  tasks.json   (surowe dane z generatora – NIE edytuj ręcznie)
          images.json  (rysunki: id -> data URI)
          fixes/*.json (ręczne poprawki):
            - fixes/<id>.json       – poprawka jednego zadania (nazwa pliku = id zadania)
            - fixes/fixes_NN.json   – partia poprawek: {"<id>": {...poprawka...}, ...}
            Pliki są czytane alfabetycznie; późniejszy plik nadpisuje pola wcześniejszego.
Wyjście:  build/tasks.clean.json  (dane dla build_site.py)
          do-przegladu.json       (zadania z wykrytymi problemami)

Format jednej poprawki (cały plik <id>.json albo wartość w fixes_NN.json):
  {
    "answer": "A",                       # dowolne pole zadania -> nadpisuje wartość z tasks.json
    "options": {"A": "...", ...},
    "_ignore": ["otwarte_z_abcd"],       # kody kontroli uznanych za fałszywy alarm
    "_note": "dlaczego ta poprawka",     # komentarz, pomijany przy budowaniu
    "_drop": true                        # usuń zadanie z bazy
  }
W zadaniach dowodowych (type "proof") pole answer ma być puste.
"""
import json
import re
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TASKS = ROOT / "tasks.json"
IMAGES = ROOT / "images.json"
FIXES = ROOT / "fixes"
OUT = ROOT / "build" / "tasks.clean.json"
REVIEW = ROOT / "do-przegladu.json"

FIELDS = ["id", "level", "sheet", "number", "page", "points", "section", "topic", "difficulty",
          "type", "question", "options", "answer", "solution", "has_figure", "review"]
META = {"_ignore", "_note", "_drop"}
LEVELS = {"podstawowy", "rozszerzony"}
DIFFS = {"łatwe", "średnie", "trudne"}
TYPES = {"abcd", "pf", "open", "proof"}
FIG_RE = re.compile(r"\[\[FIG:([^\]]+)\]\]")
INLINE_ABCD = re.compile(r"(^|\s)A\.\s.*\sB\.\s.*\sC\.\s.*\sD\.\s", re.S)
PF_RE = re.compile(r"^[PF](\s*,\s*[PF])*$")
ANSWER_JUNK = re.compile(r"Arkusz pokazowy|zdając|otrzymuje|punkt|zasad\w* oceniania|poprawn\w* metod|rozwiązanie poprawne|\(odp\. ?[A-F]\)", re.I)

CHECKS = {
    "nieznana_wartosc": "level / difficulty / type spoza dozwolonych wartości",
    "pusta_tresc": "brak treści zadania (question)",
    "abcd_bez_opcji": "zadanie zamknięte ABCD bez kompletu opcji A–D",
    "abcd_zla_odpowiedz": "odpowiedź ABCD nie jest jedną literą A–D",
    "otwarte_z_abcd": "typ 'open', ale treść zawiera warianty A. B. C. D. (pewnie zamknięte)",
    "pf_zla_odpowiedz": "odpowiedź P/F nie ma postaci np. 'P, F'",
    "brak_odpowiedzi": "brak odpowiedzi (answer) w zadaniu innym niż dowód",
    "odpowiedz_z_komentarzem": "answer zawiera komentarz z zasad oceniania / dopisek zamiast samego wyniku",
    "dowod_z_odpowiedzia": "zadanie dowodowe ma niepuste answer (powinno być puste)",
    "brak_rozwiazania": "brak rozwiązania (solution)",
    "brak_rysunku": "odwołanie [[FIG:…]] do rysunku, którego nie ma w images.json",
    "has_figure_niezgodne": "has_figure nie zgadza się z obecnością [[FIG:…]] w treści",
    "nieparzyste_dolary": "nieparzysta liczba znaków $ (niedomknięty wzór LaTeX)",
    "nawiasy_klamrowe": "niezbalansowane nawiasy { } we wzorze LaTeX",
    "znak_zastepczy": "znak � (zepsute kodowanie z PDF-a)",
}


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _validate(name, tid, fx, ids):
    if not isinstance(fx, dict):
        return f"{name}: poprawka dla '{tid}' nie jest obiektem JSON"
    if tid not in ids:
        return f"{name}: nie ma zadania o id '{tid}' w tasks.json"
    bad = [k for k in fx if k not in FIELDS and k not in META]
    if bad or "id" in fx:
        return f"{name} ['{tid}']: nieznane/niedozwolone pola {bad or ['id']}"
    unknown_ign = [c for c in fx.get("_ignore", []) if c not in CHECKS]
    if unknown_ign:
        return f"{name} ['{tid}']: nieznane kody w _ignore {unknown_ign}"
    return None


def load_fixes(ids):
    """Zwraca {id: poprawka}. Obsługuje fixes/<id>.json oraz partie fixes/*.json ({id: poprawka})."""
    fixes, errors, files = {}, [], 0
    if not FIXES.is_dir():
        return fixes, errors, files
    for p in sorted(FIXES.glob("*.json")):
        try:
            data = load_json(p)
        except json.JSONDecodeError as e:
            errors.append(f"{p.name}: niepoprawny JSON ({e})")
            continue
        if not isinstance(data, dict):
            errors.append(f"{p.name}: oczekiwano obiektu JSON")
            continue
        items = {p.stem: data} if p.stem in ids else data   # pojedyncze zadanie albo partia
        files += 1
        for tid, fx in items.items():
            err = _validate(p.name, tid, fx, ids)
            if err:
                errors.append(err)
                continue
            cur = fixes.setdefault(tid, {})
            ign = set(cur.get("_ignore", [])) | set(fx.get("_ignore", []))
            cur.update(fx)
            if ign:
                cur["_ignore"] = sorted(ign)
    return fixes, errors, files


def math_segments(s):
    parts = re.split(r"(?<!\\)\$", s)
    return parts[1::2]


def check(t, images):
    issues = []
    add = issues.append
    if t.get("level") not in LEVELS or t.get("difficulty") not in DIFFS or t.get("type") not in TYPES:
        add("nieznana_wartosc")
    q = t.get("question") or ""
    if not q.strip():
        add("pusta_tresc")
    typ, ans = t.get("type"), (t.get("answer") or "").strip()
    opts = t.get("options")
    if typ == "abcd":
        if not isinstance(opts, dict) or any(not str(opts.get(k) or "").strip() for k in "ABCD"):
            add("abcd_bez_opcji")
        if ans not in ("A", "B", "C", "D"):
            add("abcd_zla_odpowiedz")
    if typ == "open" and INLINE_ABCD.search(q):
        add("otwarte_z_abcd")
    if typ == "pf" and not PF_RE.match(ans):
        add("pf_zla_odpowiedz")
    if typ != "proof" and not ans:
        add("brak_odpowiedzi")
    if typ != "proof" and ans and (ANSWER_JUNK.search(ans) or len(ans) > 160):
        add("odpowiedz_z_komentarzem")
    if typ == "proof" and ans:
        add("dowod_z_odpowiedzia")
    if not (t.get("solution") or "").strip():
        add("brak_rozwiazania")
    texts = [q, t.get("answer") or "", t.get("solution") or ""]
    if isinstance(opts, dict):
        texts += [str(v or "") for v in opts.values()]
    joined = "\n".join(texts)
    if any(f not in images for f in FIG_RE.findall(joined)):
        add("brak_rysunku")
    if bool(t.get("has_figure")) != bool(FIG_RE.search(q)):
        add("has_figure_niezgodne")
    if any(len(re.findall(r"(?<!\\)\$", s)) % 2 for s in texts):
        add("nieparzyste_dolary")
    else:
        for s in texts:
            if any(seg.replace("\\{", "").count("{") != seg.replace("\\}", "").count("}") for seg in math_segments(s)):
                add("nawiasy_klamrowe")
                break
    if "�" in joined:
        add("znak_zastepczy")
    return issues


def main():
    tasks = load_json(TASKS)
    images = load_json(IMAGES)
    ids = Counter(t["id"] for t in tasks)
    dups = [i for i, n in ids.items() if n > 1]
    if dups:
        sys.exit(f"BŁĄD: powtórzone id w tasks.json: {dups[:10]}")

    fixes, errors, fix_files = load_fixes(set(ids))
    if errors:
        print("BŁĘDY w fixes/:", *errors, sep="\n  ", file=sys.stderr)
        sys.exit(1)

    clean, review, stats, dropped = [], [], Counter(), 0
    for raw in tasks:
        fx = fixes.get(raw["id"], {})
        if fx.get("_drop"):
            dropped += 1
            continue
        t = dict(raw)
        t.update({k: v for k, v in fx.items() if k not in META})
        ignored = set(fx.get("_ignore", []))
        issues = [c for c in check(t, images) if c not in ignored]
        t["review"] = issues
        clean.append(t)
        if issues:
            stats.update(issues)
            review.append({
                "id": t["id"], "sheet": t["sheet"], "level": t["level"], "number": t["number"],
                "page": t["page"], "type": t["type"], "issues": issues,
                "fix_file": "fixes/fixes_NN.json",
                "question": (t.get("question") or "")[:300],
            })

    OUT.parent.mkdir(exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(clean, f, ensure_ascii=False, indent=1)
        f.write("\n")
    report = {
        "generated": datetime.now().isoformat(timespec="seconds"),
        "tasks_total": len(clean),
        "fixes_applied": len(fixes),
        "fix_files": fix_files,
        "dropped": dropped,
        "to_review": len(review),
        "difficulty_closed": dict(Counter(t["difficulty"] for t in clean if t["type"] in ("abcd", "pf"))),
        "by_check": {c: {"count": stats[c], "opis": CHECKS[c]} for c in CHECKS if stats[c]},
        "tasks": review,
    }
    with open(REVIEW, "w", encoding="utf-8", newline="\n") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write("\n")

    used = {f for t in clean for f in FIG_RE.findall(json.dumps(t, ensure_ascii=False))}
    unused = len(set(images) - used)
    print(f"Zadania: {len(tasks)} w tasks.json, {len(clean)} po czyszczeniu (usunięte: {dropped}), poprawione zadania: {len(fixes)} (plików w fixes/: {fix_files})")
    print(f"Do przeglądu: {len(review)} zadań -> {REVIEW.name}")
    for c, n in stats.most_common():
        print(f"  {n:4}  {c}")
    closed = Counter(t["difficulty"] for t in clean if t["type"] in ("abcd", "pf"))
    print("Trudność zadań zamkniętych:", ", ".join(f"{d} {closed[d]}" for d in ("łatwe", "średnie", "trudne")))
    if unused:
        print(f"Uwaga: {unused} rysunków w images.json nie jest używanych")
    print(f"Zapisano {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
