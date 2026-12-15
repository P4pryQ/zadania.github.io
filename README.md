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

## Tryb edytora (dla właściciela)

Otwórz stronę z `?edit=1` (np. `index.html?edit=1`) albo naciśnij **Ctrl+Shift+E**. Edytor ma wyszukiwarkę (ID, treść, arkusz) i filtry
(„do sprawdzenia”, „brak rozwiązania”, „brak odpowiedzi”, „zmienione”), a formularz pokazuje podgląd na żywo.
Zmiany są trzymane w tej przeglądarce. **Eksportuj plik** pobiera `fixes_NN.json`. Zapisz go w `fixes/`, uruchom
`python clean_tasks.py && python build_site.py`, a potem zrób commit i push. Po przebudowie wyeksportowane zmiany same znikają z kopii roboczej.

### Zgłoszenia błędów w edytorze

Edytor ma filtr **„zgłoszone – otwarte / wszystkie”** i sortowanie **„najstarsze / najnowsze zgłoszenia”**. Przy zadaniu widać listę zgłoszeń
z przyciskami „Oznacz jako załatwione” i „Usuń”. Strona nie ma serwera, więc:
- zgłoszenia wysłane z tej przeglądarki dodają się same,
- zgłoszenia innych osób przychodzą e-mailem (Web3Forms). Treść e-maili wklej w edytorze: **Zgłoszenia → Importuj**.
  Każde zgłoszenie od teraz ma w tekście linię „Data zgłoszenia”.

Zgłoszenia są zapisane w localStorage tej przeglądarki. „Eksportuj zgłoszenia (JSON)” robi kopię zapasową
(`zgloszenia_*.json` jest w `.gitignore`, bo opisy nie powinny być publiczne).
