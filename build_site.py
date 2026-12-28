#!/usr/bin/env python3
"""build_site.py – składa index.html z src/ i danych.

Wejście:  src/template.html  (szkielet HTML z miejscami {{STYLES}}, {{TASKS_JSON}}, {{AI_TASKS_JSON}}, {{IMAGES_JSON}}, {{SOLUTIONS_SRC}}, {{EDITOR_META}}, {{APP_JS}})
          src/styles.css, src/app.js
          build/tasks.clean.json  (wynik clean_tasks.py)
          images.json + fixes/img/*  (rysunki)
          zadania_ai.json  (zadania ułożone przez AI – tylko do „Podobnych zadań”)
Wyjście:  index.html  (strona dla GitHub Pages – nie edytuj go ręcznie)
          rozwiazania-<skrót>.js  (rozwiązania zadań, wczytywane na żądanie)
          img/*      (rysunki jako osobne pliki, nazwa = skrót treści; ładowane leniwie, cache przeglądarki;
                      folder jest generowany – nieużywane pliki są z niego usuwane)

Użycie:   python clean_tasks.py && python build_site.py
          python build_site.py --tasks tasks.json   # budowa z surowych danych (bez fixes/)
"""
import argparse
import base64
import hashlib
import json
import struct
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
CLEAN = ROOT / "build" / "tasks.clean.json"
IMG_OUT = ROOT / "img"
EXT = {"image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg"}
FIG_RE = re.compile(r"\[\[FIG:([^\]]+)\]\]")


def read(p):
    with open(p, encoding="utf-8", newline="") as f:
        return f.read()


def embed(obj):
    # Format zgodny z pierwotnym generatorem: zwarty JSON, "<" jako \u003c,
    # żeby treść zadań nigdy nie zamknęła znacznika <script>.
    s = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return s.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def image_size(data, ext):
    """(szerokość, wysokość) z nagłówka PNG/JPEG – żeby strona nie skakała przy wczytywaniu rysunków."""
    try:
        if ext == "png" and data[:8] == b"\x89PNG\r\n\x1a\n":
            return struct.unpack(">II", data[16:24])
        if ext == "jpg":
            i = 2
            while i < len(data):
                if data[i] != 0xFF:
                    break
                marker, seg = data[i + 1], struct.unpack(">H", data[i + 2:i + 4])[0]
                if marker in (0xC0, 0xC1, 0xC2):
                    h, w = struct.unpack(">HH", data[i + 5:i + 9])
                    return w, h
                i += 2 + seg
    except struct.error:
        pass
    return None


def write_images(images):
    """Zapisuje rysunki (data URI) do img/<skrót>.<ext>; zwraca {id: [ścieżka, szer., wys.]}."""
    IMG_OUT.mkdir(exist_ok=True)
    out, keep = {}, set()
    for fid, uri in sorted(images.items()):
        head, b64 = uri.split(",", 1)
        ext = EXT.get(head[5:].split(";")[0], "png")
        data = base64.b64decode(b64)
        name = hashlib.sha1(data).hexdigest()[:16] + "." + ext
        path = IMG_OUT / name
        if not path.exists() or path.read_bytes() != data:
            path.write_bytes(data)
        keep.add(name)
        out[fid] = ["img/" + name, *(image_size(data, ext) or (0, 0))]
    for p in IMG_OUT.iterdir():
        if p.is_file() and p.name not in keep:
            p.unlink()
    return out


def write_solutions(tasks):
    """Rozwiązania w osobnym pliku (strona wczytuje je dopiero, gdy są potrzebne); nazwa = skrót treści, stare pliki są usuwane."""
    body = "window.ROZW=" + embed({t["id"]: t["solution"] for t in tasks if t.get("solution")}) + ";\n"
    name = "rozwiazania-" + hashlib.sha1(body.encode("utf-8")).hexdigest()[:12] + ".js"
    for p in ROOT.glob("rozwiazania-*.js"):
        if p.name != name:
            p.unlink()
    with open(ROOT / name, "w", encoding="utf-8", newline="") as f:
        f.write(body)
    return name


def load_ai_tasks(tasks):
    """Zadania ułożone przez AI (zadania_ai.json). Błąd w którymkolwiek (także w sprawdzeniu wyniku) przerywa budowę."""
    path = ROOT / "zadania_ai.json"
    if not path.exists():
        return []
    import sprawdz_zadania_ai
    if sprawdz_zadania_ai.main():
        sys.exit("BŁĄD: zadania_ai.json – popraw albo usuń zadania wypisane wyżej")
    ai, errors = json.loads(read(path))["zadania"], []
    # poprawki i decyzje właściciela z edytora: wpisy „ai-…” w fixes/*.json ("stan": podobne | glowna | usun)
    by, changed = {t["id"]: t for t in ai}, set()
    for p in sorted((ROOT / "fixes").glob("*.json")):
        data = json.loads(read(p))
        for tid, fx in (data.items() if isinstance(data, dict) else ()):
            if not tid.startswith("ai-"):
                continue
            if tid not in by or not isinstance(fx, dict):
                errors.append(f"{p.name}: nie ma zadania AI '{tid}'")
                continue
            by[tid].update({k: v for k, v in fx.items() if not k.startswith("_")})
            if set(fx) - {"stan", "_note"}:
                changed.add(tid)
    for t in ai:
        if t.get("stan", "podobne") not in ("podobne", "glowna", "usun"):
            errors.append(f"{t['id']}: nieznany stan „{t['stan']}”")
    # po ręcznej poprawce właściciela niezgodność ze sprawdzeniem to ostrzeżenie (sprawdzenie zna starą treść)
    for tid, msg in sprawdz_zadania_ai.sprawdz(ai)[0]:
        if tid in changed and by[tid].get("stan") != "usun":
            print(f"UWAGA {tid} (poprawione w edytorze): {msg}")
    ai = [t for t in ai if t.get("stan") != "usun"]
    skills = {(s, lv) for t in tasks for s in t.get("skills", []) for lv in (t["level"], "podstawowy", "rozszerzony")}
    topics = {(t["level"], t["section"], t["topic"]) for t in tasks}
    seen = {t["id"] for t in tasks}
    for t in ai:
        if not re.fullmatch(r"ai-[pr]-\d+", t["id"]) or t["id"] in seen:
            errors.append(f"{t['id']}: złe albo powtórzone id")
        seen.add(t["id"])
        if (t["level"], t["section"], t["topic"]) not in topics:
            errors.append(f"{t['id']}: nie ma takiego działu/tematu na tym poziomie")
        errors += [f"{t['id']}: nieznana umiejętność „{s}”" for s in t["skills"] if (s, t["level"]) not in skills]
        texts = [t["question"], t["answer"], t.get("solution") or "", *(t.get("options") or {}).values()]
        if not t["question"] or not t.get("solution") or (t["type"] != "proof" and not t["answer"]):
            errors.append(f"{t['id']}: pusta treść, odpowiedź albo rozwiązanie")
        if any(x.count("$") % 2 or x.count("{") != x.count("}") or "[[FIG:" in x for x in texts):
            errors.append(f"{t['id']}: niezamknięty wzór albo rysunek")
        if (t["type"] == "abcd") != (sorted(t.get("options") or {}) == list("ABCD")):
            errors.append(f"{t['id']}: opcje nie pasują do typu")
    if errors:
        sys.exit("BŁĄD: zadania_ai.json\n  " + "\n  ".join(errors))
    return ai


MATHJAX = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js"


def write_sw(html, solutions):
    """sw.js (aplikacja na telefon / offline) z src/sw.js: wersja = skrót strony i rysunków, lista plików do zapisania w telefonie."""
    files = ["./", "manifest.webmanifest", "wybrane_wzory_matematyczne.pdf", MATHJAX, solutions]
    files += sorted("icons/" + p.name for p in (ROOT / "icons").glob("*.png"))
    files += sorted("img/" + p.name for p in IMG_OUT.iterdir() if p.is_file())
    h = hashlib.sha1(html.encode("utf-8"))
    for name in files:
        h.update(name.encode())
    for p in [SRC / "sw.js", ROOT / "manifest.webmanifest"]:
        h.update(p.read_bytes())
    sw = read(SRC / "sw.js").replace("{{VERSION}}", h.hexdigest()[:12]).replace("{{PRECACHE}}", json.dumps(files, indent=0))
    with open(ROOT / "sw.js", "w", encoding="utf-8", newline="") as f:
        f.write(sw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tasks", type=Path, default=CLEAN, help="plik zadań (domyślnie build/tasks.clean.json)")
    ap.add_argument("--out", type=Path, default=ROOT / "index.html")
    args = ap.parse_args()

    tasks_path = args.tasks if args.tasks.is_absolute() else (Path.cwd() / args.tasks)
    if not tasks_path.exists():
        sys.exit(f"BŁĄD: brak {tasks_path} – uruchom najpierw: python clean_tasks.py")
    if tasks_path == CLEAN:
        newest = max([(ROOT / "tasks.json").stat().st_mtime, (ROOT / "images.json").stat().st_mtime]
                     + [p.stat().st_mtime for p in [ROOT / "umiejetnosci.json", ROOT / "podstawa2023.json"] if p.exists()]
                     + [p.stat().st_mtime for p in (ROOT / "fixes").glob("*.json")]
                     + [p.stat().st_mtime for p in (ROOT / "fixes" / "img").glob("*")])
        if CLEAN.stat().st_mtime < newest:
            sys.exit("BŁĄD: build/tasks.clean.json jest starszy niż tasks.json / images.json / umiejetnosci.json / podstawa2023.json / fixes/ – uruchom: python clean_tasks.py")

    tasks = json.loads(read(tasks_path))
    if any(str(t.get("id", "")).startswith("pryw-") for t in tasks):
        sys.exit("BŁĄD: w danych są prywatne zadania (pryw-…) – strona jest publiczna")
    from clean_tasks import load_images   # images.json + rysunki z fixes/img/
    images = load_images()
    template, css, js = read(SRC / "template.html"), read(SRC / "styles.css"), read(SRC / "app.js")

    if re.search(r"</script", js, re.I):
        sys.exit("BŁĄD: src/app.js zawiera '</script' – zapisz jako '<\\/script'")
    if re.search(r"</style", css, re.I):
        sys.exit("BŁĄD: src/styles.css zawiera '</style'")

    used = {f for t in tasks for f in FIG_RE.findall(json.dumps(t, ensure_ascii=False))}
    images = {k: v for k, v in images.items() if k in used}  # tylko rysunki używane przez zadania
    images = write_images(images)                             # osobne pliki w img/ zamiast base64 w HTML

    # Dane dla trybu edytora (?edit=1): następny wolny numer fixes_NN.json i zadania z własnym plikiem fixes/<id>.json
    fix_nums = [int(m.group(1)) for p in (ROOT / "fixes").glob("fixes_*.json") if (m := re.fullmatch(r"fixes_(\d+)", p.stem))]
    task_ids = {t["id"] for t in tasks}
    single = sorted(p.stem for p in (ROOT / "fixes").glob("*.json") if p.stem in task_ids)
    meta = {"next_fix": max(fix_nums, default=0) + 1, "single_ids": single}
    # do-oceny.json: zgłoszenia „od autora bazy” (np. trudność do ustalenia) – edytor dodaje je raz do listy zgłoszeń
    seed = ROOT / "do-oceny.json"
    if seed.exists():
        meta["reports"] = [r for r in json.loads(read(seed)).get("reports", []) if r.get("task") in task_ids and r.get("id")]

    ai_tasks = load_ai_tasks(tasks)
    # każde niezatwierdzone zadanie AI trafia do „zgłoszonych” w edytorze, żeby właściciel mógł je przejrzeć
    meta["reports"] = meta.get("reports", []) + [
        {"id": "spr-" + t["id"], "task": t["id"], "date": "2026-12-25T00:00:00Z", "cat": "Zadanie AI do sprawdzenia",
         "desc": "Zadanie ułożone przez AI (umiejętność: " + ", ".join(t["skills"]) + "). Sprawdź treść, wynik i rozwiązanie, a potem wybierz, co z nim zrobić."}
        for t in ai_tasks if t.get("stan") != "glowna"]
    solutions = write_solutions(tasks + ai_tasks)
    ai_light = [{k: v for k, v in t.items() if k != "solution" and v is not None} for t in ai_tasks]
    # trudność zadań (licz_trudnosc.py) – pole „lz” do skali trudności arkuszy
    lz = json.loads(read(ROOT / "trudnosc.json"))["zadania"]
    if brak := [t["id"] for t in tasks if t["id"] not in lz]:
        print(f"UWAGA: {len(brak)} zadań bez trudności – uruchom: python licz_trudnosc.py")
    light = [{**{k: v for k, v in t.items() if k != "solution"}, **({"lz": lz[t["id"]]} if t["id"] in lz else {})} for t in tasks]
    parts = {"STYLES": css, "SOLUTIONS_SRC": solutions, "TASKS_JSON": embed(light), "AI_TASKS_JSON": embed(ai_light), "IMAGES_JSON": embed(images), "EDITOR_META": embed(meta), "APP_JS": js}
    missing = [k for k in parts if "{{%s}}" % k not in template]
    if missing:
        sys.exit(f"BŁĄD: w src/template.html brakuje miejsc: {missing}")
    html = re.sub(r"\{\{(STYLES|SOLUTIONS_SRC|TASKS_JSON|AI_TASKS_JSON|IMAGES_JSON|EDITOR_META|APP_JS)\}\}", lambda m: parts[m.group(1)], template)

    with open(args.out, "w", encoding="utf-8", newline="") as f:
        f.write(html)
    write_sw(html, solutions)
    img_mb = sum(p.stat().st_size for p in IMG_OUT.iterdir()) / 1e6
    n_main = sum(t.get("stan") == "glowna" for t in ai_tasks)
    print(f"Zapisano {args.out.name}: {len(tasks)} zadań + {n_main} zatwierdzonych od AI + {len(ai_tasks) - n_main} od AI tylko w podobnych, {len(html.encode('utf-8')) / 1e6:.2f} MB; rysunki: {len(images)} w img/ ({img_mb:.2f} MB, ładowane przy przewijaniu)")


if __name__ == "__main__":
    main()
