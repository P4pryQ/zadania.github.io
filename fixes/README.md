# fixes/ – ręczne poprawki zadań

`tasks.json` to surowy wynik generatora – **nie edytuj go ręcznie** (kolejne generowanie nadpisałoby poprawki).
Każda poprawka to osobny plik `fixes/<id-zadania>.json`, np. `fixes/p-2023czerwiecmaturapodstawowa-1.json`:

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
