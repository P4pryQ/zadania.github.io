# Zadania maturalne z matematyki – formuła 2023

| Plik / katalog | Rola |
|---|---|
| `tasks.json` | surowe dane zadań z generatora – nie edytuj ręcznie |
| `images.json` | rysunki do zadań (`id` → data URI), odwołania `[[FIG:id]]` w treści |
| `fixes/` | ręczne poprawki, jeden plik na zadanie (opis w `fixes/README.md`) |
| `src/template.html` | szkielet strony z miejscami `{{STYLES}}`, `{{TASKS_JSON}}`, `{{IMAGES_JSON}}`, `{{APP_JS}}` |
| `src/styles.css` | style |
| `src/app.js` | logika (filtry, tryb nauki, generator arkusza, zgłoszenia) |
| `clean_tasks.py` | `tasks.json` + `fixes/` → `build/tasks.clean.json` oraz raport `do-przegladu.json` |
| `build_site.py` | `src/` + `build/tasks.clean.json` + `images.json` → `index.html` |
| `index.html` | gotowa strona (generowana – nie edytuj ręcznie) |

```
python clean_tasks.py
python build_site.py
```
