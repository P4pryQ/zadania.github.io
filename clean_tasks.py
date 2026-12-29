#!/usr/bin/env python3
"""clean_tasks.py – nakłada poprawki z fixes/ na tasks.json i sprawdza jakość danych.

Wejście:  tasks.json   (surowe dane z generatora – NIE edytuj ręcznie)
          images.json  (rysunki: id -> data URI)
          fixes/merge_formuly.json (pary identycznych zadań formuły 2015 i 2023 do scalenia)
          umiejetnosci.json (umiejętności do przycisku „Podobne zadania” -> pola "skills" i "same")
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
Nowe zadanie (spoza tasks.json, np. arkusze formuły 2015): wpis w partii z "_new": true i kompletem pól
  {"<nowe-id>": {"_new": true, "level": ..., "formula": "2015", "sheet": ..., "number": ..., "page": ...,
                 "points": ..., "section": ..., "topic": ..., "difficulty": ..., "type": ..., "question": ...,
                 "options": ... | null, "answer": ..., "solution": ..., "has_figure": ...}}
Rysunki spoza images.json: fixes/img/<id>.png|jpg|svg (odwołanie w treści: [[FIG:<id>]] w osobnej linii).
W zadaniach dowodowych (type "proof") pole answer ma być puste.
Pole "formulas" (lista, np. ["2015", "2023"]): brak w tasks.json = ["2023"]; można je zmienić poprawką
("formulas": [...]; dawny zapis "formula": "2015" też działa).

Scalanie formuł (fixes/merge_formuly.json): {"pairs": {"<id zadania 2015>": "<id zadania 2023>", ...}}
  Po nałożeniu poprawek zadanie 2015 znika jako osobny wpis, a zadanie 2023 (zostaje jego id, treść, rozwiązanie
  i postęp „Zrobione”) dostaje "formulas": ["2015", "2023"] oraz "also": [{id, formula, sheet, number, page, points}]
  z danymi arkusza 2015. Usunięcie pary z pliku cofa scalenie. Jeśli poprawka zadania 2023 sama ustawia "formulas",
  wygrywa ta poprawka.

Powtórki w arkuszach (fixes/arkusze_powtorki.json): zadanie arkusza, które jest już w bazie z innego arkusza, nie jest
  dodawane drugi raz – istniejące zadanie dostaje kolejny wpis w "also", więc arkusz jest kompletny.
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

FIELDS = ["id", "level", "formulas", "sheet", "number", "page", "points", "section", "topic", "difficulty",
          "type", "question", "options", "answer", "solution", "has_figure", "review"]
META = {"_ignore", "_note", "_drop", "_new"}
LEGACY = {"formula"}                # dawne pole: "formula": "2015" == "formulas": ["2015"]
NEW_REQUIRED = [f for f in FIELDS if f not in ("id", "review", "formulas")]
MERGE = FIXES / "merge_formuly.json"
REPEATS = FIXES / "arkusze_powtorki.json"
IMG_DIR = FIXES / "img"
SKILLS = ROOT / "umiejetnosci.json"
CORE = ROOT / "podstawa2023.json"
IMG_MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml"}
LEVELS = {"podstawowy", "rozszerzony"}
FORMULAS = {"2023", "2015"}      # formuła egzaminu maturalnego
DEFAULT_FORMULA = "2023"         # zadania bez pola "formula" w tasks.json należą do formuły 2023
DIFFS = {"łatwe", "średnie", "trudne"}
TYPES = {"abcd", "pf", "open", "proof"}
FIG_RE = re.compile(r"\[\[FIG:([^\]]+)\]\]")
INLINE_ABCD = re.compile(r"(^|\s)A\.\s.*\sB\.\s.*\sC\.\s.*\sD\.\s", re.S)
PF_RE = re.compile(r"^[PF](\s*,\s*[PF])*$")
PF_TEXT = re.compile(r"Oceń prawdziwość")
SENTENCE = re.compile(r"[a-ząęółśżźćń]{4,}\s+[a-ząęółśżźćń]{4,}", re.I)
MATH_SEG = re.compile(r"(?<!\\)\$([^$]*)(?<!\\)\$")
BROKEN_ROOT = re.compile(r"\\sqrt\{\}|\\sqrt\[2\]")
PART_NO_SEMI = re.compile(r"[^;\s]\s+[2-9]\.\s")
# ślady zepsutego OCR wzorów w rozwiązaniu: osierocone liczniki/mianowniki w osobnych liniach („111”, „2”),
# puste nawiasy i pierwiastki, rozbite układy równań „$\{$”, sklejone ułamki, resztki stopek arkusza
SOL_BROKEN = re.compile(
    r"(?m)^\s*\d+\s*$"
    r"|\\sqrt\{\}|\\sqrt\[2\]|\(\)|\\frac\{\}|\{\}|==|=\)|\(\+|\+\+|(?<![\^_]\{)[-+]\}|\(\^|_\{n\}l_|l_\{\\to"
    r"|\$\\\{\$|\$\\\{ "
    r"|\$\\frac\{[^{}]*\}\{[^{}]*\}\\frac\{[^{}]*\}\{[^{}]*\}\$"
    r"|Komunikat o wymaganiach|Arkusz pokazowy|Kolejne zadania|Wypełnia|Maks\. liczba|podstawy programowej|nerówności między")
ANSWER_JUNK = re.compile(r"Arkusz pokazowy|zdając|otrzymuje|punkt|zasad\w* oceniania|poprawn\w* metod|rozwiązanie poprawne|\(odp\. ?[A-F]\)", re.I)

CHECKS = {
    "nieznana_wartosc": "level / formula / difficulty / type spoza dozwolonych wartości",
    "pusta_tresc": "brak treści zadania (question)",
    "abcd_bez_opcji": "zadanie zamknięte ABCD bez kompletu opcji A–D",
    "abcd_zla_odpowiedz": "odpowiedź ABCD nie jest jedną literą A–D",
    "otwarte_z_abcd": "typ 'open', ale treść zawiera warianty A. B. C. D. (pewnie zamknięte)",
    "pf_zla_odpowiedz": "odpowiedź P/F nie ma postaci np. 'P, F'",
    "odpowiedz_zdaniem": "zadanie otwarte: answer to zdanie (np. „Zatem rozwiązaniem jest …”) zamiast samego wyniku",
    "otwarte_prawda_falsz": "typ 'open', ale treść to „Oceń prawdziwość…” (powinno być type 'pf')",
    "pf_stwierdzenia": "zadanie P/F: treść nie kończy się ponumerowanymi stwierdzeniami „1. …”, „2. …” w liczbie równej liczbie odpowiedzi",
    "brak_odpowiedzi": "brak odpowiedzi (answer) w zadaniu innym niż dowód",
    "odpowiedz_z_komentarzem": "answer zawiera komentarz z zasad oceniania / dopisek zamiast samego wyniku",
    "odpowiedz_z_obliczeniami": "zadanie otwarte: answer to łańcuch obliczeń (wzór zaczyna się od „=” albo ma kilka „=”) lub zepsuty pierwiastek z OCR zamiast samego wyniku",
    "czesci_bez_srednika": "zadanie otwarte: części „1. …”, „2. …” nie są rozdzielone średnikiem (strona nie rozdzieli ich przy sprawdzaniu)",
    "dowod_z_odpowiedzia": "zadanie dowodowe ma niepuste answer (powinno być puste)",
    "brak_rozwiazania": "brak rozwiązania (solution)",
    "zasady_oceniania": "w treści lub rozwiązaniu zostały zasady oceniania dla egzaminatora (schemat punktów, „zdający otrzymuje…”, dyskalkulia, tabelka punktów)",
    "rozwiazanie_zepsute_wzory": "rozwiązanie ma ślady zepsutego OCR wzorów (liczniki/mianowniki w osobnych liniach, puste \\sqrt{} lub (), rozbity układ $\\{$, resztki stopki arkusza)",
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
    bad = [k for k in fx if k not in FIELDS and k not in META and k not in LEGACY]
    if bad or "id" in fx:
        return f"{name} ['{tid}']: nieznane/niedozwolone pola {bad or ['id']}"
    unknown_ign = [c for c in fx.get("_ignore", []) if c not in CHECKS]
    if unknown_ign:
        return f"{name} ['{tid}']: nieznane kody w _ignore {unknown_ign}"
    return None


def load_images():
    """images.json + dodatkowe rysunki z fixes/img/ (nazwa pliku bez rozszerzenia = id rysunku)."""
    import base64
    images = load_json(IMAGES)
    if IMG_DIR.is_dir():
        for p in sorted(IMG_DIR.iterdir()):
            mime = IMG_MIME.get(p.suffix.lower())
            if mime:
                images[p.stem] = f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode("ascii")
    return images


def load_fixes(ids):
    """Zwraca ({id: poprawka}, błędy, liczba plików, [id nowych zadań w kolejności]).
    Obsługuje fixes/<id>.json oraz partie fixes/*.json ({id: poprawka}); wpisy z "_new": true dodają zadania."""
    fixes, errors, files, new_ids = {}, [], 0, []
    if not FIXES.is_dir():
        return fixes, errors, files, new_ids
    loaded = []
    for p in sorted(FIXES.glob("*.json")):
        if p in (MERGE, REPEATS):
            continue
        try:
            data = load_json(p)
        except json.JSONDecodeError as e:
            errors.append(f"{p.name}: niepoprawny JSON ({e})")
            continue
        if not isinstance(data, dict):
            errors.append(f"{p.name}: oczekiwano obiektu JSON")
            continue
        loaded.append((p, data))
    # najpierw nowe zadania (żeby późniejsze pliki mogły je poprawiać)
    for p, data in loaded:
        if p.stem in ids:
            continue
        for tid, fx in data.items():
            if isinstance(fx, dict) and fx.get("_new"):
                if tid in ids:
                    errors.append(f"{p.name}: '_new' dla '{tid}', ale takie id już istnieje")
                    continue
                missing = [k for k in NEW_REQUIRED if k not in fx] + ([] if "formula" in fx or "formulas" in fx else ["formulas"])
                if missing:
                    errors.append(f"{p.name} ['{tid}']: nowe zadanie bez pól {missing}")
                    continue
                if tid not in new_ids:
                    new_ids.append(tid)
    ids = set(ids) | set(new_ids)
    for p, data in loaded:
        items = {p.stem: data} if p.stem in ids else data   # pojedyncze zadanie albo partia
        files += 1
        for tid, fx in items.items():
            if tid.startswith("ai-"):      # zadania ułożone przez AI – te poprawki nakłada build_site.py (load_ai_tasks)
                continue
            err = _validate(p.name, tid, fx, ids)
            if err:
                errors.append(err)
                continue
            cur = fixes.setdefault(tid, {})
            ign = set(cur.get("_ignore", [])) | set(fx.get("_ignore", []))
            cur.update(fx)
            if ign:
                cur["_ignore"] = sorted(ign)
    return fixes, errors, files, new_ids


def math_segments(s):
    parts = re.split(r"(?<!\\)\$", s)
    return parts[1::2]


GRADING = re.compile(r"dyskalkuli|zasad\w* oceniania|schemat oceniania|zdając(?:y|ego|emu)\b(?! zalicza egzamin)|^\d pkt –|Maks\. liczba pkt", re.I | re.M)


def check(t, images):
    issues = []
    add = issues.append
    fs = t.get("formulas")
    if t.get("level") not in LEVELS or not isinstance(fs, list) or not fs or any(f not in FORMULAS for f in fs) or t.get("difficulty") not in DIFFS or t.get("type") not in TYPES:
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
    if typ == "open" and SENTENCE.search(re.sub(r"(?<!\\)\$[^$]*(?<!\\)\$", " ", ans)):
        add("odpowiedz_zdaniem")
    if typ == "open" and PF_TEXT.search(q):
        add("otwarte_prawda_falsz")
    if typ == "pf":
        n = len(ans.split(","))
        tail = [l.strip() for l in q.strip().split("\n")][-n:]
        if len(tail) < n or any(not l.startswith(f"{k + 1}. ") for k, l in enumerate(tail)):
            add("pf_stwierdzenia")
    if typ != "proof" and not ans:
        add("brak_odpowiedzi")
    if typ != "proof" and ans and (ANSWER_JUNK.search(ans) or len(ans) > 160):
        add("odpowiedz_z_komentarzem")
    if typ == "open" and (any(m.lstrip().startswith("=") or m.count("=") >= 2 for m in MATH_SEG.findall(ans)) or BROKEN_ROOT.search(ans)):
        add("odpowiedz_z_obliczeniami")
    if typ == "open" and PART_NO_SEMI.search(ans):
        add("czesci_bez_srednika")
    if typ == "proof" and ans:
        add("dowod_z_odpowiedzia")
    if not (t.get("solution") or "").strip():
        add("brak_rozwiazania")
    if SOL_BROKEN.search(t.get("solution") or ""):
        add("rozwiazanie_zepsute_wzory")
    if GRADING.search(q + "\n" + (t.get("solution") or "")):
        add("zasady_oceniania")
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


def formulas_of(fx, raw):
    """Lista formuł zadania: poprawka "formulas" > poprawka "formula" > tasks.json > domyślna."""
    if "formulas" in fx:
        v = fx["formulas"]
        return sorted({str(x) for x in v}) if isinstance(v, list) else v
    one = fx.get("formula") or raw.get("formula") or DEFAULT_FORMULA
    return [str(one)]


def merge_formulas(clean, fixes):
    """Scala pary z fixes/merge_formuly.json. Zwraca (liczba scalonych par, błędy, różnice metadanych)."""
    if not MERGE.exists():
        return 0, [], []
    try:
        pairs = load_json(MERGE).get("pairs", {})
    except (json.JSONDecodeError, AttributeError) as e:
        return 0, [f"{MERGE.name}: niepoprawny plik ({e})"], []
    by = {t["id"]: t for t in clean}
    errors, diffs, drop = [], [], set()
    targets = Counter(pairs.values())
    for src_id, dst_id in pairs.items():
        src, dst = by.get(src_id), by.get(dst_id)
        if src is None or dst is None:
            errors.append(f"{MERGE.name}: brak zadania '{src_id if src is None else dst_id}'")
            continue
        if targets[dst_id] > 1 or src_id in pairs.values() or dst_id in pairs:
            errors.append(f"{MERGE.name}: zadanie '{dst_id}' występuje w więcej niż jednej parze")
            continue
        if src["level"] != dst["level"] or set(src["formulas"]) & set(dst["formulas"]):
            errors.append(f"{MERGE.name}: '{src_id}' i '{dst_id}' – inny poziom albo ta sama formuła")
            continue
        for k in ("points", "section", "topic", "type"):
            if src.get(k) != dst.get(k):
                diffs.append((dst_id, src_id, k, src.get(k), dst.get(k)))
        # trudności nie porównujemy: obowiązuje wartość zadania 2023 (ujednolicona w fixes_36/37, patrz fixes/README.md)
        if "formulas" not in fixes.get(dst_id, {}):
            dst["formulas"] = sorted(set(dst["formulas"]) | set(src["formulas"]))
        dst.setdefault("also", []).append({"id": src_id, "formula": "/".join(src["formulas"]), "sheet": src["sheet"],
                                            "number": src["number"], "page": src["page"], "points": src["points"]})
        drop.add(src_id)
    clean[:] = [t for t in clean if t["id"] not in drop]
    return len(drop), errors, diffs


def add_repeats(clean):
    """Dopisuje arkuszom zadania, które są już w bazie z innego arkusza (REPEATS), i sprawdza sumę punktów. Zwraca błędy."""
    if not REPEATS.exists():
        return []
    try:
        sheets = load_json(REPEATS)["sheets"]
    except (json.JSONDecodeError, KeyError, TypeError) as e:
        return [f"{REPEATS.name}: niepoprawny plik ({e!r})"]
    by, errors = {t["id"]: t for t in clean}, []

    def in_sheet(sh):
        return [(p["number"], t["points"]) for t in clean if t["level"] == sh["level"]
                for p in [t, *t.get("also", [])] if p["sheet"] == sh["sheet"]]

    for sh in sheets:
        taken = {n for n, _ in in_sheet(sh)}
        if not taken and not sh.get("only_repeats"):   # literówka w nazwie arkusza; "only_repeats" = cały arkusz to powtórki
            errors.append(f"{REPEATS.name}: nie ma arkusza „{sh['sheet']}” ({sh['level']})")
            continue
        for it in sh["tasks"]:
            t = by.get(it["task"])
            if t is None or t["level"] != sh["level"]:
                errors.append(f"{REPEATS.name}: brak zadania '{it['task']}' na poziomie {sh['level']}")
            elif it["number"] in taken or sh["sheet"] in {p["sheet"] for p in [t, *t.get("also", [])]}:
                errors.append(f"{REPEATS.name}: „{sh['sheet']}” – zad. {it['number']} albo '{it['task']}' już jest w tym arkuszu")
            else:
                taken.add(it["number"])
                t.setdefault("also", []).append({"id": it["task"], "formula": "2015", "sheet": sh["sheet"],
                                                 "number": it["number"], "page": it["page"], "points": t["points"]})
        total = sum(p for _, p in in_sheet(sh))
        if total != sh["points"]:
            errors.append(f"{REPEATS.name}: „{sh['sheet']}” ({sh['level']}) ma {total} pkt zamiast {sh['points']}")
    return errors


def add_skills(clean):
    """Dopisuje zadaniom "skills" (nazwy umiejętności) i "same" (id niemal identycznych zadań) z umiejetnosci.json.
    Zwraca (błędy, id zadań z opisanych działów bez żadnej umiejętności)."""
    if not SKILLS.exists():
        return [], []
    try:
        data = load_json(SKILLS)
    except json.JSONDecodeError as e:
        return [f"{SKILLS.name}: niepoprawny JSON ({e})"], []
    by, errors = {t["id"]: t for t in clean}, []
    for section, skills in data.get("dzialy", {}).items():
        for skill, ids in skills.items():
            for tid in ids:
                if tid not in by:
                    errors.append(f"{SKILLS.name}: „{skill}” – nie ma zadania '{tid}' (scalone zadanie 2015 ma id wersji 2023)")
                elif skill in by[tid].setdefault("skills", []):
                    errors.append(f"{SKILLS.name}: „{skill}” – '{tid}' wpisane dwa razy")
                else:
                    by[tid]["skills"].append(skill)
    for group in data.get("te_same", []):
        for tid in group:
            if tid not in by:
                errors.append(f"{SKILLS.name}: te_same – nie ma zadania '{tid}'")
            else:
                by[tid]["same"] = sorted(set(by[tid].get("same", [])) | (set(group) - {tid}))
    return errors, [t["id"] for t in clean if t["section"] in data.get("dzialy", {}) and not t.get("skills")]


def add_core(clean):
    """Dopisuje zadaniom pole "core" ({"s": "poza"|"granica", "w": powód}) z podstawa2023.json. Zwraca błędy."""
    if not CORE.exists():
        return []
    try:
        data = load_json(CORE)
    except json.JSONDecodeError as e:
        return [f"{CORE.name}: niepoprawny JSON ({e})"]
    by, errors = {t["id"]: t for t in clean}, []
    for status in ("poza", "granica"):
        for why, ids in data.get(status, {}).items():
            for tid in ids:
                if tid not in by:
                    errors.append(f"{CORE.name}: nie ma zadania '{tid}' (scalone zadanie 2015 ma id wersji 2023)")
                elif "core" in by[tid]:
                    errors.append(f"{CORE.name}: '{tid}' wpisane dwa razy")
                else:
                    by[tid]["core"] = {"s": status, "w": why}
    return errors


def main():
    tasks = load_json(TASKS)
    images = load_images()
    ids = Counter(t["id"] for t in tasks)
    dups = [i for i, n in ids.items() if n > 1]
    if dups:
        sys.exit(f"BŁĄD: powtórzone id w tasks.json: {dups[:10]}")

    fixes, errors, fix_files, new_ids = load_fixes(set(ids))
    if errors:
        print("BŁĘDY w fixes/:", *errors, sep="\n  ", file=sys.stderr)
        sys.exit(1)

    clean, review, stats, dropped = [], [], Counter(), 0
    for raw in tasks + [{"id": i} for i in new_ids]:
        fx = fixes.get(raw["id"], {})
        if fx.get("_drop"):
            dropped += 1
            continue
        t = dict(raw) if raw["id"] not in new_ids else {k: None for k in FIELDS} | {"id": raw["id"]}
        t.pop("formula", None)
        t.update({k: v for k, v in fx.items() if k not in META and k not in LEGACY})
        t["formulas"] = formulas_of(fx, raw)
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

    merged, merr, mdiffs = merge_formulas(clean, fixes)
    if merr:
        print("BŁĘDY w scalaniu formuł:", *merr, sep="\n  ", file=sys.stderr)
        sys.exit(1)
    rerr = add_repeats(clean)
    if rerr:
        print("BŁĘDY w powtórkach arkuszy:", *rerr, sep="\n  ", file=sys.stderr)
        sys.exit(1)
    serr, untagged = add_skills(clean)
    serr += add_core(clean)
    if serr:
        print("BŁĘDY w umiejętnościach:", *serr, sep="\n  ", file=sys.stderr)
        sys.exit(1)
    if untagged:
        print(f"Uwaga: {len(untagged)} zadań z opisanych działów nie ma umiejętności (bez przycisku „Podobne zadania”):", *untagged, sep="\n  ")
    kept = {t["id"] for t in clean}
    review = [r for r in review if r["id"] in kept]
    stats = Counter(c for r in review for c in r["issues"])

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
        "merged_formulas": merged,
        "merge_metadata_diffs": [{"id": d, "id_2015": src, "field": k, "2015": v15, "2023": v23} for d, src, k, v15, v23 in mdiffs],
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
    print(f"Zadania: {len(tasks)} w tasks.json + {len(new_ids)} nowych z fixes/, {len(clean)} po czyszczeniu (usunięte: {dropped}), poprawione zadania: {len(fixes) - len(new_ids)} (plików w fixes/: {fix_files})")
    print(f"Scalone pary formuł 2015+2023: {merged} (różnice metadanych: {len(mdiffs)})")
    print("Formuła (zadanie scalone liczy się w obu):", ", ".join(f"{k} {v}" for k, v in sorted(Counter(f for t in clean for f in t["formulas"]).items())))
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
