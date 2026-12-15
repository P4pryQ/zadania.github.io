#!/usr/bin/env python3
"""build_site.py – składa index.html z src/ i danych.

Wejście:  src/template.html  (szkielet HTML z miejscami {{STYLES}}, {{TASKS_JSON}}, {{IMAGES_JSON}}, {{EDITOR_META}}, {{APP_JS}})
          src/styles.css, src/app.js
          build/tasks.clean.json  (wynik clean_tasks.py)
          images.json + fixes/img/*  (rysunki)
Wyjście:  index.html  (jeden samodzielny plik dla GitHub Pages – nie edytuj go ręcznie)

Użycie:   python clean_tasks.py && python build_site.py
          python build_site.py --tasks tasks.json   # budowa z surowych danych (bez fixes/)
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
CLEAN = ROOT / "build" / "tasks.clean.json"
FIG_RE = re.compile(r"\[\[FIG:([^\]]+)\]\]")


def read(p):
    with open(p, encoding="utf-8", newline="") as f:
        return f.read()


def embed(obj):
    # Format zgodny z pierwotnym generatorem: zwarty JSON, "<" jako \u003c,
    # żeby treść zadań nigdy nie zamknęła znacznika <script>.
    s = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return s.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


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
                     + [p.stat().st_mtime for p in (ROOT / "fixes").glob("*.json")]
                     + [p.stat().st_mtime for p in (ROOT / "fixes" / "img").glob("*")])
        if CLEAN.stat().st_mtime < newest:
            sys.exit("BŁĄD: build/tasks.clean.json jest starszy niż tasks.json / images.json / fixes/ – uruchom: python clean_tasks.py")

    tasks = json.loads(read(tasks_path))
    from clean_tasks import load_images   # images.json + rysunki z fixes/img/
    images = load_images()
    template, css, js = read(SRC / "template.html"), read(SRC / "styles.css"), read(SRC / "app.js")

    if re.search(r"</script", js, re.I):
        sys.exit("BŁĄD: src/app.js zawiera '</script' – zapisz jako '<\\/script'")
    if re.search(r"</style", css, re.I):
        sys.exit("BŁĄD: src/styles.css zawiera '</style'")

    used = {f for t in tasks for f in FIG_RE.findall(json.dumps(t, ensure_ascii=False))}
    images = {k: v for k, v in images.items() if k in used}  # tylko rysunki używane przez zadania

    # Dane dla trybu edytora (?edit=1): następny wolny numer fixes_NN.json i zadania z własnym plikiem fixes/<id>.json
    fix_nums = [int(m.group(1)) for p in (ROOT / "fixes").glob("fixes_*.json") if (m := re.fullmatch(r"fixes_(\d+)", p.stem))]
    task_ids = {t["id"] for t in tasks}
    single = sorted(p.stem for p in (ROOT / "fixes").glob("*.json") if p.stem in task_ids)
    meta = {"next_fix": max(fix_nums, default=0) + 1, "single_ids": single}

    parts = {"STYLES": css, "TASKS_JSON": embed(tasks), "IMAGES_JSON": embed(images), "EDITOR_META": embed(meta), "APP_JS": js}
    missing = [k for k in parts if "{{%s}}" % k not in template]
    if missing:
        sys.exit(f"BŁĄD: w src/template.html brakuje miejsc: {missing}")
    html = re.sub(r"\{\{(STYLES|TASKS_JSON|IMAGES_JSON|EDITOR_META|APP_JS)\}\}", lambda m: parts[m.group(1)], template)

    with open(args.out, "w", encoding="utf-8", newline="") as f:
        f.write(html)
    print(f"Zapisano {args.out.name}: {len(tasks)} zadań, {len(images)} rysunków, {len(html.encode('utf-8')) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
