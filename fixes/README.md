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
`fixes_38.json` – podstawowy, grudzień 2026 (próbny CKE, formuła 2023, `MMAP-P0-100-2612`): 35 zadań (1–34, w tym 18.1 i 18.2) z rysunkami `p-2026grudzienprobnapodstawowa-f*.png`. Wyniki są z zasad oceniania CKE, a rozwiązania zadań zamkniętych dopisano ręcznie. Wszystko sprawdzono rachunkiem.
`fixes_39.json` – 63 poprawione wyniki (answer) zadań otwartych. Zamiast łańcucha obliczeń albo zdania jest sam wynik końcowy. Poprawiono błędne wyniki z OCR (np. „1/n” zamiast 2, „x+3x” zamiast x=−6) i uzupełniono brakujące części (objętość przy „oblicz objętość i pole”, x₀ przy stycznej itd.). W zadaniach kodowanych formuły 2015 wynikiem są trzy cyfry do wpisania. Nowe kontrole w `clean_tasks.py`: `odpowiedz_z_obliczeniami` i `czesci_bez_srednika`.
`fixes_40.json` – naprawione rozwiązania 95 zadań, w których OCR rozsypał wzory: liczniki i mianowniki w osobnych liniach, puste `\sqrt{}` i `()`, układy równań rozbite na `$\{$`, ułamki piętrowe, granice `_{n}l_{\to }im`, symbole Newtona `(^{n}_{k})`. Usunięto też resztki stopek i zasad oceniania z arkusza. Przy okazji poprawiono treść kilku zadań (granice, logarytmy, wzory funkcji) oraz błąd z klucza `a_n=5+15n` → `a_n=15n-10`. Obrazki zawierające tylko wzór zastąpiono LaTeX-em, a prawdziwe rysunki zostały. Sposoby, których nie dało się odtworzyć, usunięto; zostały pozostałe sposoby z klucza. Wszystkie wzory przechodzą MathJax bez błędów. Nowa kontrola w `clean_tasks.py`: `rozwiazanie_zepsute_wzory`.
`fixes_41.json` – podpunkty z kropką w 5 zadaniach: złączone zdania urwane w połowie linii. Samo dzielenie na linie robi strona (`splitBullets` w `src/app.js`): każde `$\bullet$` w treści i rozwiązaniu zaczyna nową linię, więc w danych nie trzeba tego poprawiać.
`fixes_42.json` – usunięte zasady oceniania dla egzaminatorów z 4 rozwiązań (w trzech obrazki z samym tekstem przepisano na LaTeX) i stopka tabelki punktów z 2 treści. Nowa kontrola w `clean_tasks.py`: `zasady_oceniania`. „Uwagi” z innymi sposobami rozwiązania zostają.
`fixes_43.json` – 3 treści z rozsypaną tabelką odpowiedzi lub luźnymi napisami z rysunku; rysunek działki (czerwiec 2023, zad. 33) narysowany od nowa: `p-2023czerwiecmaturapodstawowa-f33.png`.

`fixes_44.json` – podstawowy, maj 2022 (formuła 2015, `EMAP-P0-100-2205`): 35 zadań z rysunkami `p-2022majmaturapodstawowa-f*.png`. Wyniki zgodne z zasadami oceniania CKE (wersja A), rozwiązania napisane ręcznie.

`fixes_45.json` – podstawowy, czerwiec 2022 (termin dodatkowy, formuła 2015, `EMAP-P0-100-2206`): 35 zadań z rysunkami `p-2022czerwiecmaturapodstawowa-f*.png`, tak samo jak wyżej.

`fixes_46.json` – podstawowy, sierpień 2022 (poprawkowy, formuła 2015, `EMAP-P0-100-2208`): 35 zadań z rysunkami `p-2022sierpienpoprawkowapodstawowa-f*.png`, tak samo jak wyżej.

`fixes_47.json` – 35 nowych zadań: wrzesień 2022 (arkusz diagnostyczny CKE, poziom podstawowy, formuła 2023).

`fixes_48.json` – 35 nowych zadań: grudzień 2022 (próbny CKE, formuła 2023). Zad. 5 pominięte, bo jest już jako p-2023sierpienpoprawkowapodstawowa-30.

`fixes_71.json` – 6 zadań z literami do tabeli: dopisane „……” w miejscach na odpowiedź i sama lista liter w wyniku (`B, D`), żeby strona pokazała listy wyboru.

`fixes_49.json` – 35 nowych zadań: marzec 2021 (próbny CKE, formuła 2015).

`fixes_50.json` – 35 nowych zadań: maj 2021 (główny, formuła 2015).

`fixes_51.json` – 35 nowych zadań: czerwiec 2021 (dodatkowy, formuła 2015).

`fixes_52.json` – 34 nowe zadania: sierpień 2021 (poprawkowy, formuła 2015); zad. 3 to powtórka p-2025majmaturastarapodstawowa-1 (te same liczby, inne błędne odpowiedzi B–D), dopisana w `arkusze_powtorki.json`.

`fixes_53.json` – 34 nowe zadania: kwiecień 2020 (próbny CKE, formuła 2015).

`fixes_54.json` – 34 nowe zadania: czerwiec 2020 (termin główny, formuła 2015).

`fixes_55.json` – 3 nowe zadania (24, 25, 27): czerwiec 2020, stara matura; pozostałe zadania tego arkusza są w `arkusze_powtorki.json`. Mają etykietę formuły 2015.

`fixes_56.json` – 34 nowe zadania: lipiec 2020 (termin dodatkowy, formuła 2015).

`fixes_57.json` – 33 nowe zadania: wrzesień 2020 (termin poprawkowy, formuła 2015); zad. 27 to samo co p-2020lipiecmaturapodstawowa-30, dopisane w `arkusze_powtorki.json`.

`fixes_58.json` – poprawki istniejących zadań: arkusz przykładowy CKE 2023 (poziom podstawowy) porównany z oryginałem (rysunki `p-2023przykladowyarkuszckepodstawowa-f*.png` w zad. 8, 10, 11, 21, 27, 30, wzory i podziały linii), klamry funkcji określonych kilkoma wzorami w 6 zadaniach, 8 zmienionych działów i tematów (także w innych arkuszach).

`fixes_59.json` – 15 nowych zadań: maj 2022, poziom rozszerzony (termin główny, formuła 2015, `EMAP-R0-100-2205`). Umiejętności do podobnych zadań dopisane od razu.

`fixes_60.json` – 15 nowych zadań: czerwiec 2022, poziom rozszerzony (termin dodatkowy, formuła 2015, `EMAP-R0-100-2206`). Zad. 4: treść jest nieścisła (trójkąt 5, 5, 8 nie jest ostrokątny), w rozwiązaniu jest uwaga. Zad. 12: w zasadach oceniania CKE jest literówka we wzorze na objętość, wynik jest z pełnego rozwiązania.

`fixes_61.json` – 13 nowych zadań: grudzień 2022, poziom rozszerzony (próbny CKE, formuła 2023, `MMAP-R0-100-2212`).

`fixes_62.json` – 15 nowych zadań: marzec 2021, poziom rozszerzony (próbny CKE, formuła 2015, `EMAP-R0-100-2103`).

`fixes_63.json` – 15 nowych zadań: maj 2021, poziom rozszerzony (termin główny, formuła 2015, `EMAP-R0-100-2105`).

`fixes_64.json` – 15 nowych zadań: czerwiec 2021, poziom rozszerzony (termin dodatkowy, formuła 2015, `EMAP-R0-100-2106`).

`fixes_65.json` – 15 nowych zadań: kwiecień 2020, poziom rozszerzony (próbny CKE, formuła 2015, `MMA-R1`).

`fixes_66.json` – 15 nowych zadań: czerwiec 2020, poziom rozszerzony (termin główny, formuła 2015, `MMA-R1_1P-202`).

`fixes_67.json` – 3 nowe zadania (1, 8, 10) ze „starej” matury z czerwca 2020, poziom rozszerzony; pozostałe powtarzają się z arkuszem formuły 2015 (`arkusze_powtorki.json`).

`fixes_68.json` – 15 nowych zadań: lipiec 2020, poziom rozszerzony (termin dodatkowy, formuła 2015, `MMA-R1_1P-203`).

`fixes_70.json` – podpunkty w osobnych liniach w 5 rozwiązaniach (wyniki „1. …; 2. …” dzieli na linie sama strona, w danych zostaje średnik).

`fixes_72.json` – nagłówki „Sposób I/II/III” w rozwiązaniu zadania 2 z matury rozszerzonej, maj 2023 (strona dzieli po nich rozwiązanie na zakładki).

`fixes_73.json` – 34 nowe zadania: maj 2015, poziom podstawowy (termin główny, formuła 2015, `MMA-P1_1P-152`), z rysunkami `p-2015majmaturapodstawowa-f*.png`. Wyniki zgodne z zasadami oceniania CKE (wersja I), rozwiązania napisane ręcznie i sprawdzone osobnym rachunkiem.

`fixes_74.json` – 34 nowe zadania: czerwiec 2015, poziom podstawowy (termin dodatkowy, formuła 2015, `MMA-P1_1P-153`), tak samo jak wyżej. Klucz CKE ma do zadań zamkniętych same litery, więc te rozwiązania są własne.

`fixes_75.json` – 34 nowe zadania: sierpień 2015, poziom podstawowy (termin poprawkowy, formuła 2015, `MMA-P1_1P-154`), tak samo jak wyżej.

`fixes_76.json` – 34 nowe zadania: maj 2016, poziom podstawowy (termin główny, formuła 2015, `MMA-P1_1P-162`), tak samo jak wyżej.

`fixes_77.json` – 5 nowych zadań (26, 27, 28, 31, 33): maj 2016, stara matura, poziom podstawowy; pozostałe 29 zadań powtarza się z arkuszem formuły 2015 (`arkusze_powtorki.json`). Mają etykietę formuły 2015.

`fixes_78.json` – 33 nowe zadania: czerwiec 2016, poziom podstawowy (termin dodatkowy, `MMA-P1_1P-163`). Ten sam arkusz obowiązywał w formule 2015 i w starej maturze.

`fixes_79.json` – 34 nowe zadania: sierpień 2016, poziom podstawowy (termin poprawkowy, `MMA-P1_1P-164`). Ten sam arkusz obowiązywał w formule 2015 i w starej maturze.

`fixes_80.json` – 34 nowe zadania: maj 2017, poziom podstawowy (termin główny, formuła 2015, `MMA-P1_1P-172`). Wszystkie 34 zadania powtarzają się w arkuszu starej matury z maja 2017 (`arkusze_powtorki.json`); różni się tylko pytanie w zadaniu 18 (współczynnik kierunkowy zamiast tangensa kąta, ten sam wynik) i kolejność odpowiedzi w zadaniu 22.

`fixes_81.json` – 34 nowe zadania: czerwiec 2017, poziom podstawowy (termin dodatkowy, `MMA-P1_1P-173`). Arkusz z sierpnia 2017 (termin poprawkowy, `MMA-P1_1P-174`, formuła 2015 i stara matura) nie ma własnych zadań: wszystkie 34 powtórzono w arkuszu próbnym z kwietnia 2020 (`arkusze_powtorki.json`).

`fixes_82.json` – 34 nowe zadania: maj 2018, poziom podstawowy (termin główny, formuła 2015, `MMA-P1_1P-182`).
`fixes_83.json` – 2 nowe zadania ze starej matury z maja 2018 (18 i 27); pozostałe 32 są w `arkusze_powtorki.json`. Różnice bez wpływu na wynik: w zadaniu 7 odpowiedź B podaje $x=0$, $x=2$ zamiast $x=0$, $x=-2$, a w zadaniu 14 kąt nazwano $LMK$ zamiast $LKM$ (na rysunku $\alpha$ jest przy $K$).
`fixes_84.json` – 34 nowe zadania: czerwiec 2018, poziom podstawowy (termin dodatkowy, `MMA-P1_1P-183`).
`fixes_85.json` – 33 nowe zadania: sierpień 2018, poziom podstawowy (termin poprawkowy, `MMA-P1_1P-184`). Zadanie 12 jest powtórką zadania 10 z czerwca 2018 (`arkusze_powtorki.json`), tylko odpowiedzi są w innej kolejności: w sierpniu poprawna jest D, w czerwcu B.
`fixes_86.json` – 34 nowe zadania: maj 2019, poziom podstawowy (termin główny, formuła 2015, `MMA-P1_1P-192`).
`fixes_87.json` – 3 nowe zadania ze starej matury z maja 2019 (21, 22 i 26); pozostałe 31 jest w `arkusze_powtorki.json`.

`fixes_88.json` – 34 nowe zadania: czerwiec 2019, poziom podstawowy (termin dodatkowy, `MMA-P1_1P-193`).

`fixes_89.json` – 33 nowe zadania: sierpień 2019, poziom podstawowy (termin poprawkowy, `MMA-P1_1P-194`). Zadanie 16 jest powtórką zadania 22 ze starej matury z maja 2019 (`arkusze_powtorki.json`), tylko odpowiedzi są w innej kolejności.

`fixes_90.json` – 16 nowych zadań: maj 2015, poziom rozszerzony (termin główny, formuła 2015, `MMA-R1_1P-152`), z rysunkami `r-2015majmaturarozszerzona-f*.png`. Wyniki zgodne z zasadami oceniania CKE i sprawdzone osobnym rachunkiem. Zadanie z kratkami na cyfry jest zapisane jako otwarte, a w `answer` są same cyfry.

`fixes_91.json` – 16 nowych zadań: czerwiec 2015, poziom rozszerzony (termin dodatkowy, formuła 2015, `MMA-R1_1P-153`), tak samo jak wyżej. Klucz CKE ma do zadań zamkniętych same litery, więc te rozwiązania są własne.

`fixes_92.json` – 16 nowych zadań: maj 2016, poziom rozszerzony (termin główny, formuła 2015, `MMA-R1_1P-162`).

`fixes_93.json` – 17 nowych zadań: czerwiec 2016, poziom rozszerzony (termin dodatkowy, formuła 2015, `MMA-R1_1P-163`).

`fixes_94.json` – 15 nowych zadań: maj 2017, poziom rozszerzony (termin główny, formuła 2015, `MMA-R1_1P-172`).

`fixes_95.json` – 15 nowych zadań: czerwiec 2017, poziom rozszerzony (termin dodatkowy, formuła 2015, `MMA-R1_1P-173`).

`fixes_96.json` – 15 nowych zadań: maj 2018, poziom rozszerzony (termin główny, formuła 2015, `MMA-R1_1P-182`). Czerwiec 2018 (`MMA-R1_1P-183`) to w całości arkusz z kwietnia 2020, więc jest tylko w `arkusze_powtorki.json`.

`fixes_97.json` – 15 nowych zadań: maj 2019, poziom rozszerzony (termin główny, formuła 2015, `MMA-R1_1P-192`).

`fixes_98.json` – 14 nowych zadań: czerwiec 2019, poziom rozszerzony (termin dodatkowy, formuła 2015, `MMA-R1_1P-193`). Zadanie 6 jest w `arkusze_powtorki.json` (lipiec 2020, zadanie 13).

`fixes_99.json` – rysunki ucięte przy wycinaniu z arkuszy 2023–2026 (poziom podstawowy) wycięte od nowa z PDF-ów CKE: 55 rysunków z pełnymi opisami osi, literami wariantów i legendą, 9 kolejnych oczyszczonych z resztek tekstu. Nowe pliki w `fixes/img/` mają te same id co w `images.json`, więc je zastępują. W treści usunięto opisy zastępcze pod wykresami i powtórzone litery. Przy okazji z arkusza poprawiono układy A i C (maj 2023, zad. 10), brakujący warunek (czerwiec 2026, zad. 27) i rozsypane wzory w rozwiązaniach (maj 2023, zad. 26; marzec 2026, zad. 21 i 26; czerwiec 2026, zad. 31).

`fixes_69.json` – kontrola końcowa rozszerzonych: nagłówki sposobów z obrazków przepisane na tekst (3 zadania), treść zadania 11 z arkusza przykładowego 2023 z oryginału; w `fixes/img/` 20 starszych rysunków wyciętych od nowa (resztki tekstu, ucięte brzegi).
`fixes_32.json` – poprawione wyniki (answer) 19 zadań rozszerzonych formuły 2023, uszkodzone przez OCR, wykryte przy scalaniu formuł.
`fixes_33.json` – 30 zadań prawda/fałsz zapisanych wcześniej jako otwarte: typ `pf`, uporządkowana treść.
`fixes_34.json` – 47 zadań otwartych, w których answer był zdaniem z zasad oceniania: sam wynik; przy okazji usunięte resztki arkusza i zasady oceniania z rozwiązań. `fixes_35.json` – błędy OCR w opcjach i treści (m.in. zgubione podstawy logarytmów i wykładniki), sprawdzone z arkuszami CKE.

**Zadania prawda/fałsz (`type: "pf"`):** treść kończy się stwierdzeniami w osobnych liniach `1. …`, `2. …` (tyle, ile wartości w `answer`, np. `"F, P"`). Strona pokazuje je jako tabelę z przyciskami P/F; kontrola `pf_stwierdzenia` w `clean_tasks.py` pilnuje tego formatu, `otwarte_prawda_falsz` wyłapuje zadania „Oceń prawdziwość…” zapisane jako otwarte, a `odpowiedz_zdaniem` – wynik zapisany zdaniem zamiast samej wartości.

## Scalanie zadań wspólnych dla formuły 2015 i 2023

`fixes/merge_formuly.json` (nie jest zwykłą partią poprawek) zawiera pary identycznych zadań:
`{"pairs": {"<id zadania 2015>": "<id zadania 2023>", ...}}`. `clean_tasks.py` po nałożeniu poprawek usuwa zadanie 2015
jako osobny wpis, a zadanie 2023 (jego id, treść, rozwiązanie i postęp „Zrobione”) dostaje `"formulas": ["2015", "2023"]`
oraz pole `also` z arkuszem, numerem, stroną i id wersji 2015. Takie zadanie widać w filtrze każdej z formuł.
Usunięcie pary z pliku cofa scalenie. Różnice w metadanych (dział, temat, punkty) trafiają do `do-przegladu.json`
(`merge_metadata_diffs`); obowiązują wartości z wersji 2023. Wyjątek: trudność – przy rozbieżnych ocenach obowiązuje
niższa z dwóch (patrz „Trudność”). Lista par i powody pominięć: `raport-scalania-formul.md`.

## Zadania powtórzone w arkuszach tej samej formuły

`fixes/arkusze_powtorki.json` uzupełnia arkusze o zadania, które są już w bazie z innego arkusza. Istniejące zadanie dostaje
kolejny wpis w `also`: na zwykłej liście i w trybie nauki jest raz, a w filtrze „Arkusz” i w arkuszu na czas należy do obu.
`points` to suma punktów całego arkusza z PDF-a – gdy się nie zgadza, `clean_tasks.py` przerywa z błędem.
Pomijasz powtórkę przy dodawaniu arkusza? Dopisz ją tutaj, inaczej arkusz będzie niepełny.

## Trudność (`difficulty`) – jedna skala dla formuły 2015 i 2023

Trudność opisuje typowe zadanie maturalne o tym poziomie i liczbie punktów, a nie odczucie autora partii poprawek.
Dotąd partie 2023 (`fixes_01`–`fixes_10`) oceniały wyżej niż partie 2015. Dla tych samych zadań wyszło 102 rozbieżności,
głównie „łatwe” w 2015 i „średnie” w 2023.

1. **Otwarte i dowody – z tabeli punktów:**

   | poziom | łatwe | średnie | trudne |
   |---|---|---|---|
   | podstawowy, otwarte | 1 pkt | 3 pkt | ≥ 4 pkt |
   | podstawowy, dowód | – | 2–3 pkt | ≥ 4 pkt |
   | rozszerzony (otwarte i dowody) | ≤ 2 pkt | 3–4 pkt | ≥ 5 pkt |

   Otwarte za 2 pkt na poziomie podstawowym ocenia się z treści. **łatwe** to zadanie schematyczne: nierówność
   kwadratowa, klasyczne prawdopodobieństwo, układ równań w zadaniu tekstowym, odczyt z wykresu lub diagramu.
   **średnie** wymaga pomysłu albo połączenia kilku faktów.
2. **Zamknięte (A–D) i P/F – z treści, wg liczby kroków:**
   - **łatwe** – jedna lub dwie rutynowe czynności: wzór, definicja, odczyt z wykresu, proste przekształcenie.
     Przykłady: log₅∛25, tg z danego cos, równanie okręgu ze środka i promienia, wzór na aₙ.
   - **średnie** – trzy lub więcej kroków albo jeden nieoczywisty element. Przykłady: parametr z warunkiem,
     kąty wpisane i środkowe w łańcuchu, kąt w bryle, dziedzina w równaniu wymiernym, zliczanie z warunkiem,
     modelowanie funkcją kwadratową.
   - **trudne** – wyjątkowo; kilka nieoczywistych kroków. Dla zadania zamkniętego za 1 pkt to rzadkość.
3. **Zadanie wspólne dla obu formuł** ma jedną trudność: przy rozbieżnych ocenach niższą z dwóch.

Ujednolicenie jest zapisane w zwykłych plikach poprawek (żadna reguła w `clean_tasks.py` niczego nie nadpisuje,
więc trudność ustawiona później w edytorze, w kolejnym `fixes_NN.json`, zawsze wygrywa):
- `fixes_36.json` – 100 zadań tylko z formuły 2023 ocenionych ponownie z treści (81 → łatwe, 19 → średnie),
- `fixes_37.json` – 39 zadań otwartych i dowodów wg tabeli punktów oraz 86 zadań wspólnych (niższa z dwóch ocen).

**Trudność do ustalenia ręcznie:** zadania, których trudności nie dało się ocenić z samego tekstu (zależy od rysunku),
są w `do-oceny.json` w katalogu głównym. `build_site.py` wbudowuje je w stronę, a edytor (`?edit=1`) dodaje je raz
do zgłoszeń z kategorią „Trudność do ustalenia”. Usunięte albo oznaczone jako załatwione już nie wracają.
Następne takie zgłoszenia dopisuj do tego pliku (pole `id` musi być unikalne).
