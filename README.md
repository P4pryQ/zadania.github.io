# Zadania maturalne z matematyki – formuła 2023

| Plik / katalog | Rola |
|---|---|
| `tasks.json` | surowe dane zadań z generatora – nie edytuj ręcznie |
| `images.json` | rysunki do zadań (`id` → data URI), odwołania `[[FIG:id]]` w treści |
| `fixes/` | ręczne poprawki, jeden plik na zadanie (opis w `fixes/README.md`) |
| `podstawa2023.json` | zadania (z obu formuł) wykraczające poza podstawę programową 2023 („poza”) lub na jej granicy („granica”), z powodem; strona pokazuje plakietkę i filtr |
| `umiejetnosci.json` | umiejętności zadań do przycisku „Podobne zadania” (nowemu zadaniu dopisz tu id przy 1–3 umiejętnościach; `clean_tasks.py` wypisze brakujące); `te_same` = niemal identyczne zadania, niepodpowiadane nawzajem |
| `src/template.html` | szkielet strony z miejscami `{{STYLES}}`, `{{TASKS_JSON}}`, `{{IMAGES_JSON}}`, `{{APP_JS}}` |
| `src/styles.css` | style |
| `src/app.js` | logika (filtry, tryb nauki, generator arkusza, zgłoszenia) |
| `clean_tasks.py` | `tasks.json` + `fixes/` + `umiejetnosci.json` → `build/tasks.clean.json` oraz raport `do-przegladu.json` |
| `build_site.py` | `src/` + `build/tasks.clean.json` + `images.json` → `index.html` + `img/` |
| `do-oceny.json` | zgłoszenia wbudowane w stronę (np. trudność do ustalenia) – edytor dodaje je raz do listy zgłoszeń |
| `index.html` | gotowa strona (generowana – nie edytuj ręcznie) |
| `rozwiazania-<skrót>.js` | rozwiązania zadań (generowane przez `build_site.py`), wczytywane przy pierwszym otwarciu rozwiązania albo na początku nauki / arkusza. Wypchnij nowy plik i usunięcie starego razem z `index.html` |
| `podglad.png`, `sitemap.xml` | obrazek podglądu linku (1200 × 630, `og:image`) i mapa strony dla Google. Adres strony jest wpisany w `src/template.html` (`canonical`, `og:url`, `og:image`) i w `sitemap.xml` – po zmianie adresu popraw oba |
| `img/` | rysunki zadań jako osobne pliki (generowane przez `build_site.py`, ładowane przy przewijaniu) – trzeba je wypchnąć razem z `index.html` |

```
python clean_tasks.py
python build_site.py
```

## Funkcje dla ucznia

- **Szybki start** – u góry strony „Ucz się” (poziom, dział, po wyborze działu także temat, trudność, typ, liczba zadań, tylko niezrobione – zawsze domyślnie odznaczone, bez zadań spoza podstawy 2023) i „Rozwiąż arkusz” (poziom, arkusz, historia). Wybory nie zmieniają filtrów listy; wybory (oprócz „tylko niezrobione”) są pamiętane do zamknięcia strony (`cke_start_v1` w sessionStorage). Tak samo filtry listy, wyszukiwanie i sortowanie (`cke_filters_v1`): po odświeżeniu zostają, po zamknięciu karty lub aplikacji strona otwiera się bez filtrów. Pod nimi, gdy są potrzebne: wznowienie rozpoczętego arkusza i „Powtórz błędne zadania (N)”. Opis „O stronie” jest zwinięty.
- **Link do zadania** – przycisk „Kopiuj link” na karcie daje adres `…/#z=<id zadania>`; po otwarciu strona pokazuje tylko to zadanie (pasek „Pokaż wszystkie zadania” wraca do listy).
- **Filtr „Arkusz”** – arkusze pogrupowane według poziomu, zadania w kolejności numerów. Zadanie scalone (formuła 2015 i 2023) należy do obu arkuszy; przy arkuszu 2015 karta pokazuje numer i stronę z tego arkusza.
- **Arkusz na czas** – przycisk „Rozwiąż arkusz” u góry strony: zadania po kolei, spis numerów, licznik 180 min (stała `EXAM_MIN` w `src/app.js`). Odpowiedzi i czas są w localStorage (`cke_exam_v1`), więc można przerwać i wznowić; czas płynie od startu, chyba że zatrzymasz go przyciskiem „Pauza” (zadania są wtedy ukryte). Po powrocie na kartę z arkuszem (zmiana karty, aplikacji, wygaszony ekran – dłużej niż 3 s, stała `AWAY_MIN`) strona pyta, czy czas miał lecieć, czy przywrócić czas sprzed wyjścia; do odpowiedzi licznik stoi. W wyniku widać łączny czas zatrzymania. Na końcu wynik w punktach: zamknięte i P/F liczone automatycznie, a przy otwartych i dowodach punkty można zmienić ręcznie.
- **Kilka luk w zadaniu** – w trybie nauki i w arkuszu na czas zadanie otwarte z kilkoma wykropkowanymi miejscami (odpowiedź `1. …; 2. …`, `1) …` albo litery `C, F`, tyle części, ile luk w treści) ma osobne pole w miejscu każdej luki (`blankParts` w `src/app.js`). Litery wybiera się z listy (zakres z treści, np. A–F albo A–D i E–H); przy „A albo B oraz 1., 2. albo 3.” (wynik `A, 2`) listy są pod treścią. Pola oceniane przez AI mają w rogu znaczek „AI” (`aiField`). Każda luka jest sprawdzana osobno; w arkuszu punkty są za każdą dobrą lukę. Litery wybierane w jednym zdaniu („… oraz …”) można wpisać w dowolnej kolejności. Enter przechodzi do następnej luki.
- **Powiększanie ułamków, potęg, indeksów i pierwiastków** – najechanie myszą na ułamek, potęgę, indeks dolny (np. $a_n$, podstawa logarytmu) lub pierwiastek stopnia n we wzorze (na telefonie: dotknięcie) pokazuje dymek z tym wyrażeniem ok. 2,6× większym (stała `FRAC_ZOOM`, lista węzłów MathJax `ZOOM_SEL` w `src/app.js`). Przy zagnieżdżeniu powiększane jest całe zewnętrzne wyrażenie. Dymek to przycięta kopia SVG z MathJax, chowa się po zjechaniu z wyrażenia lub przewinięciu.
- **Losowy arkusz próbny** – w oknie „Rozwiąż arkusz” → „losowy próbny” (`randomSheet` w `src/app.js`). Układ (kolejność, typy, punkty, działy) pochodzi z losowego arkusza formuły 2023 za 50 pkt, a zadania z różnych matur; bez zadań spoza podstawy 2023 i bez powtórek, rzadziej zadania już robione. Źródło zadania widać dopiero w wyniku. W zapisie arkusza `k` to „poziom|losowy”.
- **Historia arkuszy** – przycisk „Historia arkuszy” w oknie „Rozwiąż arkusz”. Każdy ukończony arkusz zapisuje się w localStorage (`cke_exam_hist_v1`): data, % i punkty, zdany / niezdany (podstawa: próg 30 %, stała `PASS_PCT`; rozszerzenie bez progu). „Zobacz zadania” otwiera wynik z odpowiedziami (dobre / złe, można poprawić punkty). Na górze trend % kolejnych arkuszy, osobno dla poziomu podstawowego i rozszerzonego (dymek z wynikiem po najechaniu lub dotknięciu punktu).
- **Ocena AI zadań otwartych** – w trybie nauki i w arkuszu przy zadaniu otwartym jest pole „Twoje rozwiązanie” (obliczenia, do których udało się dojść), a przy dowodzie pole na dowód. W trybie nauki przycisk „Oceń z AI” pojawia się po niezaliczonym wyniku (przy dowodzie od razu). W arkuszu po „Zakończ i sprawdź” wszystkie niezaliczone zadania otwarte (bez luk) i dowody z treścią idą do AI w jednym zapytaniu. AI proponuje punkty (lista punktów działa dalej), wskazuje prawdopodobny błąd i pokazuje poprawne rozwiązanie od tego miejsca albo prowadzi do końca. Przyciski matematyczne (√, a/b, π…) wpisują do pola, w którym ostatnio był kursor – wyniku, rozwiązania, dowodu albo luki – i nie zabierają kursora z pola (na telefonie klawiatura się nie chowa). Komplet punktów AI może dać tylko za rozwiązanie pełne: gdy polecenie pyta o kilka wartości (np. b oraz c), a podano część, ocena to „niedokończone” i mniej niż maksimum (pilnuje tego też pośrednik). Brak obliczeń nie zeruje poprawnych wartości: strona sama sprawdza, ile wymaganych wartości z klucza podano w wyniku (`partialHits`, np. poprawne b z „b oraz c”), a pośrednik przyznaje co najmniej proporcjonalną część punktów (1 z 2 wartości przy 2 pkt = 1 pkt) i AI pokazuje, jak dojść do brakujących. Ocena zapisuje się w wyniku i w historii. Szczegóły pośrednika: sekcja „Ocena AI (Cloudflare + Gemini)”.
- **Synchronizacja między urządzeniami** – przycisk „Synchronizacja” u góry strony, obok „Karty wzorów”: jedno urządzenie dostaje kod, na drugim się go wpisuje (albo skanuje kod QR lub otwiera link `…/#sync=<kod>`). Postępy się sumują, potem zmiany przechodzą same. Szczegóły niżej.
- **Lista do powtórki** – każde zadanie sprawdzone w trybie nauki lub w arkuszu zapisuje ostatni wynik (`cke_results_v1`). Błędne trafiają do statusu „do powtórki” i pod przycisk „Powtórz błędne zadania (N)”; znikają po poprawnym rozwiązaniu albo po „Usuń z powtórki”.
- **Postęp w działach** – panel pod paskiem postępu pokazuje dla każdego działu zrobione/wszystkie i skuteczność (ostatnia próba). Dział z co najmniej 3 sprawdzonymi zadaniami i skutecznością poniżej 60% jest oznaczony jako słaby.
- **Sprawdzanie wyników otwartych** (`checkAnswer`):
  - kilka rozwiązań w dowolnej kolejności („x=2 lub x=-3” = „-3; 2”);
  - przedziały i ich sumy;
  - ułamki, przecinek dziesiętny, pierwiastki;
  - wzory funkcji i równania sprawdzane przez porównanie wartości („y=0,75x-0,75” = „y=3/4(x-1)”).

  Kolejność ma znaczenie tylko tam, gdzie zmienia sens: części „1. …; 2. …” i różne niewiadome bez etykiet. Gdy wynik nie zostanie rozpoznany, przycisk „To samo, tylko inny zapis – zaliczam” zalicza zadanie i usuwa je z powtórki; działa to też w arkuszu na czas.

## Prywatność

Okno „Prywatność” (`#prBg` w `src/template.html`) opisuje, co i dokąd jest wysyłane: ocena AI (Cloudflare → Google Gemini), synchronizacja (Cloudflare), zgłoszenia (Web3Forms), GitHub Pages i jsDelivr. Otwiera je każdy przycisk z atrybutem `data-priv`. **Po zmianie wysyłanych danych lub dodaniu usługi popraw ten tekst.**

## Licznik do matury

Pod tytułem strony jest licznik dni do matury z matematyki. Datę ustawia stała `MATURA_DATE` w `src/app.js` (teraz `[2027,5,5]`). Na 30 dni przed maturą liczba robi się czerwona, w dniu matury licznik pokazuje „Dziś matura – powodzenia!”, a następnego dnia znika. **Po maturze ustaw datę na kolejny rok** i przebuduj stronę. Licznik nie ma zegara: przelicza się przy otwarciu strony i po powrocie do aplikacji.

## Aplikacja na telefon (PWA)

Sekcja „Aplikacja na telefon” nad filtrami ma przyciski **Pobierz na Androida** i **Pobierz na iPhone'a / iPada**. Strona jest aplikacją PWA, więc nie trzeba jej wrzucać do Google Play ani App Store:
- Android (Chrome / Edge / Samsung Internet): przycisk od razu otwiera systemowe okno „Zainstaluj”. Gdy przeglądarka go nie daje, pokazuje instrukcję z menu ⋮.
- iPhone / iPad: pokazuje instrukcję Safari „Udostępnij → Do ekranu początkowego”, bo Apple nie pozwala zainstalować aplikacji jednym przyciskiem.

Na telefonie filtry są schowane pod przyciskiem „Filtry” (z liczbą włączonych). Przyciski mają co najmniej 44 px, a pola tekstowe 16 px, żeby iOS nie powiększał strony. W trybie nauki i arkuszu przyciski „Sprawdź / Dalej” są przyklejone do dołu ekranu. Przycisk „Wstecz” (Android) zamyka tryb nauki, arkusz (jak „Przerwij”) lub okno, zamiast wychodzić z aplikacji.

Aplikacja otwiera się na pełnym ekranie i działa bez internetu. Postęp (zrobione, wyniki, arkusze) zapisuje się w localStorage aplikacji, a pamięć jest oznaczona jako trwała. W zainstalowanej aplikacji sekcja z przyciskami jest ukryta.

| Plik | Rola |
|---|---|
| `manifest.webmanifest` | nazwa, ikony i kolory aplikacji |
| `icons/` | ikony (192, 512, maskable, apple-touch-icon, favicon) |
| `src/sw.js` | szablon service workera |
| `sw.js` | generowany przez `build_site.py`: wersja cache to skrót strony, a lista plików do pracy offline obejmuje stronę, `img/`, kartę wzorów i MathJax |

Po każdej przebudowie `sw.js` dostaje nową wersję. Wypchnij `sw.js` razem z `index.html`: bez nowego `sw.js` aplikacje w telefonach nie zobaczą zmian.

### Oszczędzanie baterii, internetu i pamięci
- **Start z pamięci telefonu.** Strona nie jest pobierana przy każdym otwarciu. Przeglądarka sprawdza tylko `sw.js` (kilkanaście kB), a po powrocie do aplikacji najwyżej raz na godzinę.
- **Aktualizacja pobiera tylko stronę, manifest i `sw.js`.** Rysunki (nazwa to skrót treści), karta wzorów i MathJax są kopiowane z poprzedniej wersji. Gdy nowa wersja jest gotowa, pojawia się pasek „Są nowe zadania · Odśwież”. Zmiana treści PDF bez zmiany jego nazwy nie dotrze do telefonów, więc nową kartę wzorów zapisz pod nową nazwą.
- **MathJax przelicza wzory tylko w kartach blisko ekranu** i po kolei (kolejka, nigdy kilka przebiegów naraz). Przed podmianą treści zwalnia zapamiętane wzory (`typesetClear`). Wcześniej po 10 zmianach filtra w pamięci było ~4500 wzorów, teraz tylko widoczne.
- Karty poza ekranem nie są rysowane (`content-visibility:auto`). Zegar arkusza nie tyka, gdy aplikacja jest w tle: czas i tak liczy się od startu.
- Lokalnie (`http://localhost`) service worker działa tylko z `?sw=1`, żeby podczas pracy nad stroną nie pokazywać starej kopii z pamięci.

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

## Synchronizacja postępu

Bez kont: 16-znakowy losowy kod łączy urządzenia. Klient to sekcja 7e w `src/app.js`, serwer `ai-worker/src/sync.js` (ten sam Worker co ocena AI, osobny Durable Object `Sync` dla każdego kodu).

- Przesyłane: zrobione zadania, wyniki i „do powtórki”, historia arkuszy z odpowiedziami i rozwiązaniami. Nie: rozpoczęty arkusz, filtry, limity ocen AI, dane edytora.
- Konflikt: dla każdego zadania i arkusza osobno wygrywa późniejsza zmiana. Przy łączeniu nic nie ginie – zadanie zrobione na jednym z urządzeń jest zrobione na obu.
- Zmiany czekają w kolejce (`cke_sync_q_v1`), więc działa też bez internetu. Wysyłka: start, 4 s po zmianie, wyjście i powrót do karty, odzyskanie sieci.
- Limity: `LIMIT_SYNC_IP` i `LIMIT_SYNC_NEW` w `wrangler.toml`, 20 MB na kod. Dane nieużywane przez rok kasują się same.
- Wdrożenie: **najpierw** `npx wrangler deploy` w `ai-worker/`, potem strona.
- Kod QR w oknie synchronizacji zawiera ten sam link; rysuje go `qrMatrix` w `src/app.js`, bez zewnętrznej usługi. Na iPhonie link otwiera Safari, a nie zainstalowaną aplikację – tam kod trzeba przepisać.

## Ocena AI (Cloudflare + Gemini)

Strona wysyła zadania do pośrednika `ai-worker/` (Cloudflare Worker, adres w stałej `AI_URL` w `src/app.js`), a ten do Gemini API. Klucz Gemini jest tylko w sekretach Cloudflare – nigdy w repozytorium.

| Plik | Co robi |
|------|---------|
| `ai-worker/src/index.js` | `POST /ocen` (ocena), `GET /limity`, polecenie dla AI, limity (Durable Object) |
| `ai-worker/wrangler.toml` | modele (`MODEL_STRONG`, `MODEL_LIGHT`), limity dzienne, dozwolone adresy strony |

- Podział modeli: zadania z rozszerzenia i dowody (oba poziomy) – `gemini-flash-latest` (lepszy, 20 / dzień); gdy zwróci limit, przeciążenie albo nie odpowie w 25 s – `gemini-flash-lite-latest`. Zadania z podstawy – `gemini-flash-lite-latest`; Flash tylko przy przeciążeniu Flash-Lite (nie po jego limicie dziennym). Arkusz idzie jednym zapytaniem: z rozszerzenia albo z dowodem – Flash, inaczej Flash-Lite. Przy przeciążeniu (503) jedna ponowna próba po 2 s.
- Telefon: zapytanie ma skrót treści (`req`); powtórzenie w ciągu 15 min (np. po utracie zasięgu) pośrednik zwraca z pamięci bez zużycia limitu. Ocena arkusza przerwana przez brak sieci ponawia się sama po odzyskaniu połączenia lub powrocie do aplikacji; po ocenie odświeżane są tylko ocenione karty.
- Limity (doba UTC): 10 ocen w trybie nauki i 2 arkusze na urządzenie, 40 na adres IP, 450 łącznie, 12 na minutę dla wszystkich, odstęp 5 s. Limity Gemini projektu: Flash 5 / min i 20 / dzień, Flash-Lite 15 / min i 500 / dzień – po limicie Flash pośrednik omija go przez 10 min.
- Wdrożenie zmian: w `ai-worker/` – `npm install` (raz), `npx wrangler deploy`.
- Klucz: lokalnie plik `ai-worker/.dev.vars` (`GEMINI_API_KEY=…`, w `.gitignore`); w Cloudflare `npx wrangler secret bulk .dev.vars` (albo `npx wrangler secret put GEMINI_API_KEY`).
- Test lokalny: `npx wrangler dev` (adres `http://localhost:8787`, lista modeli: `/modele`); logi produkcji: `npx wrangler tail`.
