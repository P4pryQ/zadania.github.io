# fixes/ – ręczne poprawki zadań

`tasks.json` to surowy wynik generatora – **nie edytuj go ręcznie** (kolejne generowanie nadpisałoby poprawki).
Poprawki zapisuje się na dwa sposoby:

- **partia**: `fixes/fixes_NN.json` (np. `fixes_01.json`), czyli obiekt `{"<id-zadania>": {...poprawka...}, ...}`; tak zapisywane są kolejne partie poprawek,
- **pojedyncze zadanie**: `fixes/<id-zadania>.json`, w którym cały plik to jedna poprawka.

Pliki są czytane alfabetycznie; jeśli dwa pliki poprawiają to samo pole, wygrywa późniejszy.
W zadaniach dowodowych (`"type": "proof"`) pole `answer` ma być puste. W `answer` wpisuje się sam wynik końcowy, bez komentarzy z zasad oceniania.

Przykład pojedynczej poprawki, np. `fixes/p-2023czerwiecmaturapodstawowa-1.json`:

```json
{
  "type": "abcd",
  "question": "Wszystkich liczb całkowitych dodatnich spełniających nierówność $|x+5|<15$ jest",
  "options": {"A": "9", "B": "10", "C": "20", "D": "21"},
  "answer": "A",
  "_note": "zadanie zamknięte błędnie rozpoznane jako otwarte"
}
```

- `formulas`: lista formuł egzaminu, np. `["2023"]` albo `["2015", "2023"]` (zadania bez tego pola w `tasks.json` mają formułę 2023; dawny zapis `"formula": "2015"` nadal działa),
- dowolne pole zadania (`question`, `answer`, `solution`, `options`, `type`, `section`, `topic`, `difficulty`, `points`, `has_figure`…) nadpisuje wartość z `tasks.json` (pola `id` nie wolno zmieniać),
- `_ignore`: lista kodów kontroli z `do-przegladu.json`, które są fałszywym alarmem,
- `_note`: komentarz (nie trafia na stronę),
- `_drop: true`: usuwa zadanie ze strony.

Potem: `python clean_tasks.py && python build_site.py`.

## Nowe zadania (spoza `tasks.json`) i rysunki

Zadania, których nie ma w `tasks.json` (np. arkusze formuły 2015), dodaje się w partii `fixes_NN.json` wpisem z `"_new": true`
i kompletem pól: `level`, `formula` (lub `formulas`), `sheet`, `number`, `page`, `points`, `section`, `topic`, `difficulty`, `type`,
`question`, `options` (lub `null`), `answer`, `solution`, `has_figure`. Kluczem wpisu jest nowe id zadania.

Rysunki do nich zapisuje się jako `fixes/img/<id-rysunku>.png` (także `.jpg`/`.svg`), a w treści wstawia się je
w osobnej linii: `[[FIG:<id-rysunku>]]`. `images.json` zostaje bez zmian.

Partie formuły 2015: `fixes_12.json` – podstawowy, sierpień 2026 (poprawkowy); `fixes_13.json` – podstawowy, czerwiec 2026 (dodatkowy); `fixes_14.json` – podstawowy, maj 2026 (główny); `fixes_15.json` – podstawowy, sierpień 2025 (poprawkowy); `fixes_16.json` – podstawowy, czerwiec 2025 (dodatkowy); `fixes_17.json` – podstawowy, maj 2025 (główny); `fixes_18.json` – podstawowy, sierpień 2024 (poprawkowy); `fixes_19.json` – podstawowy, czerwiec 2024 (dodatkowy); `fixes_20.json` – podstawowy, maj 2024 (główny); `fixes_21.json` – podstawowy, sierpień 2023 (poprawkowy); `fixes_22.json` – podstawowy, czerwiec 2023 (dodatkowy); `fixes_23.json` – podstawowy, maj 2023 (główny); `fixes_24.json` – rozszerzony, czerwiec 2026 (dodatkowy); `fixes_25.json` – rozszerzony, maj 2026 (główny); `fixes_26.json` – rozszerzony, czerwiec 2025 (dodatkowy); `fixes_27.json` – rozszerzony, maj 2025 (główny); `fixes_28.json` – rozszerzony, czerwiec 2024 (dodatkowy); `fixes_29.json` – rozszerzony, maj 2024 (główny); `fixes_30.json` – rozszerzony, czerwiec 2023 (dodatkowy); `fixes_31.json` – rozszerzony, maj 2023 (główny).
`fixes_32.json` – poprawione wyniki (answer) 19 zadań rozszerzonych formuły 2023, uszkodzone przez OCR, wykryte przy scalaniu formuł.

## Scalanie zadań wspólnych dla formuły 2015 i 2023

`fixes/merge_formuly.json` (nie jest zwykłą partią poprawek) zawiera pary identycznych zadań:
`{"pairs": {"<id zadania 2015>": "<id zadania 2023>", ...}}`. `clean_tasks.py` po nałożeniu poprawek usuwa zadanie 2015
jako osobny wpis, a zadanie 2023 (jego id, treść, rozwiązanie i postęp „Zrobione”) dostaje `"formulas": ["2015", "2023"]`
oraz pole `also` z arkuszem, numerem, stroną i id wersji 2015. Takie zadanie widać w filtrze każdej z formuł.
Usunięcie pary z pliku cofa scalenie. Różnice w metadanych (dział, temat, trudność) trafiają do `do-przegladu.json`
(`merge_metadata_diffs`); obowiązują wartości z wersji 2023. Lista par i powody pominięć: `raport-scalania-formul.md`.
