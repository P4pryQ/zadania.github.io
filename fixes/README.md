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

- dowolne pole zadania (`question`, `answer`, `solution`, `options`, `type`, `section`, `topic`, `difficulty`, `points`, `has_figure`…) nadpisuje wartość z `tasks.json` (pola `id` nie wolno zmieniać),
- `_ignore`: lista kodów kontroli z `do-przegladu.json`, które są fałszywym alarmem,
- `_note`: komentarz (nie trafia na stronę),
- `_drop: true`: usuwa zadanie ze strony.

Potem: `python clean_tasks.py && python build_site.py`.
