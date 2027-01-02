# Zadania maturalne z matematyki – formuła 2023

| Plik / katalog | Rola |
|---|---|
| `tasks.json` | surowe dane zadań z generatora – nie edytuj ręcznie |
| `images.json` | rysunki do zadań (`id` → data URI), odwołania `[[FIG:id]]` w treści |
| `fixes/` | ręczne poprawki, jeden plik na zadanie (opis w `fixes/README.md`) |
| `podstawa2023.json` | zadania (z obu formuł) wykraczające poza podstawę programową 2023 („poza”) lub na jej granicy („granica”), z powodem; strona pokazuje plakietkę (kliknięcie odsłania powód, bo bywa podpowiedzią) i filtr |
| `umiejetnosci.json` | umiejętności zadań do przycisku „Podobne zadania” (nowemu zadaniu dopisz tu id przy 1–3 umiejętnościach; `clean_tasks.py` wypisze brakujące); `te_same` = niemal identyczne zadania, niepodpowiadane nawzajem |
| `zadania_ai.json` | zadania ułożone przez AI, pokazywane tylko w „Podobnych zadaniach” (patrz niżej) |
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

## Testy

```
node testy/uruchom.mjs            # wszystko, ok. minuty – uruchom przed każdym wypchnięciem
node testy/uruchom.mjs wydruk     # tylko wybrana grupa: dane, lista, wydruk, wyniki, odswiezenie, zglaszanie, synchronizacja, prywatne, trudnosc, historia
```

Otwierają gotowy `index.html` w niewidocznym Chrome (komputer i telefon), klikają i na końcu wypisują, co działa, a co nie. Wymagania: Node 22+, Chrome (inna ścieżka: zmienna `CHROME`), internet (MathJax), a dla synchronizacji raz `npm install` w `ai-worker/` (bez tego grupa jest pomijana).

- `dane` – czy strona jest zbudowana z aktualnych źródeł, części zadań, proporcje losowych arkuszy; `lista` – części 18.1 / 18.2, rysunki, powiększanie wzorów, sposoby rozwiązania; `wydruk` – prawdziwy PDF, karta odpowiedzi, nazwy; `odswiezenie` – powrót do nauki i arkusza po odświeżeniu; `zglaszanie` – „Zgłoś błąd” w trybie nauki (bez wysyłania); `synchronizacja` – dwa urządzenia i lokalna kopia serwera.
- Nie łączą się z serwerem AI, synchronizacji ani zgłoszeń. Udają telefon, ale nie zastępują sprawdzenia na prawdziwym (zwłaszcza iPhonie).
- Nowa grupa: plik `testy/<nazwa>.test.mjs` z `ekrany` i funkcją domyślną; `TEST_INDEX=<plik>` podstawia inną stronę, np. celowo zepsutą.

## Funkcje dla ucznia

- **Szybki start** – u góry strony „Ucz się” (poziom, dział, po wyborze działu także temat, trudność, typ, liczba zadań, tylko niezrobione – domyślnie odznaczone, chyba że włączono w „Ustawieniach”, bez zadań spoza podstawy 2023) i „Rozwiąż arkusz” (poziom, arkusz, historia). Wybory nie zmieniają filtrów listy; wybory (oprócz „tylko niezrobione”) są pamiętane do zamknięcia strony (`cke_start_v1` w sessionStorage). Tak samo filtry listy, wyszukiwanie i sortowanie (`cke_filters_v1`): po odświeżeniu zostają, po zamknięciu karty lub aplikacji strona otwiera się bez filtrów. Pod nimi, gdy są potrzebne: wznowienie rozpoczętego arkusza i „Powtórz błędne zadania (N)”. Opis „O stronie” jest zwinięty.
- **Powrót po odświeżeniu** – otwarty tryb nauki, arkusz na czas, wynik lub historia wracają po odświeżeniu strony (np. z paska „Są nowe zadania”) w to samo miejsce, z wpisaną treścią i sprawdzoną odpowiedzią (`cke_view_v1` w sessionStorage, `saveView` / `restoreView` w `src/app.js`).
- **Link do zadania** – przycisk „Kopiuj link” na karcie daje adres `…/#z=<id zadania>`; po otwarciu strona pokazuje tylko to zadanie (pasek „Pokaż wszystkie zadania” wraca do listy).
- **Filtr „Arkusz”** – arkusze pogrupowane według poziomu, zadania w kolejności numerów. Zadanie scalone (formuła 2015 i 2023) należy do obu arkuszy; przy arkuszu 2015 karta pokazuje numer i stronę z tego arkusza.
- **Arkusz na czas** – przycisk „Rozwiąż arkusz” u góry strony: zadania po kolei, spis numerów, licznik 180 min (albo dłużej, patrz „Ustawienia”). Odpowiedzi i czas są w localStorage (`cke_exam_v1`), więc można przerwać i wznowić; czas płynie od startu, chyba że zatrzymasz go przyciskiem „Pauza” (zadania są wtedy ukryte). Po powrocie na kartę z arkuszem (zmiana karty, aplikacji, wygaszony ekran – dłużej niż 3 s, stała `AWAY_MIN`) strona pyta, czy czas miał lecieć, czy przywrócić czas sprzed wyjścia; do odpowiedzi licznik stoi. W wyniku widać łączny czas zatrzymania. Na końcu wynik w punktach: zamknięte i P/F liczone automatycznie, a przy otwartych i dowodach punkty można zmienić ręcznie.
- **Kilka luk w zadaniu** – w trybie nauki i w arkuszu na czas zadanie otwarte z kilkoma wykropkowanymi miejscami (odpowiedź `1. …; 2. …`, `1) …` albo litery `C, F`, tyle części, ile luk w treści) ma osobne pole w miejscu każdej luki (`blankParts` w `src/app.js`). Litery wybiera się z listy (zakres z treści, np. A–F albo A–D i E–H); przy „A albo B oraz 1., 2. albo 3.” (wynik `A, 2`) listy są pod treścią. Pola oceniane przez AI mają w rogu znaczek „AI” (`aiField`). Każda luka jest sprawdzana osobno; w arkuszu punkty są za każdą dobrą lukę. Litery wybierane w jednym zdaniu („… oraz …”) można wpisać w dowolnej kolejności. Enter przechodzi do następnej luki.
- **Powiększanie ułamków, potęg, indeksów, pierwiastków i granic** – najechanie myszą na ułamek, potęgę, indeks dolny (np. $a_n$, podstawa logarytmu), pierwiastek stopnia n lub granicę (zapis $x\to 2$ pod „lim”) we wzorze (na telefonie: dotknięcie, także do 14 px obok – `TAP_R`) pokazuje dymek z tym wyrażeniem ok. 2,6× większym (stała `FRAC_ZOOM`, lista węzłów MathJax `ZOOM_SEL` w `src/app.js`). Przy zagnieżdżeniu powiększane jest całe zewnętrzne wyrażenie. Dymek to przycięta kopia SVG z MathJax, chowa się po zjechaniu z wyrażenia lub przewinięciu.
- **Kilka sposobów rozwiązania** – linie „Sposób I”, „Sposób II (opis)” w `solution` dzielą rozwiązanie na zakładki (`waysHTML` w `src/app.js`). Przełącza je kliknięcie zakładki, przycisk na dole sposobu, przesunięcie palcem w bok albo strzałki. Nagłówek musi być sam w linii; tekst przed pierwszym nagłówkiem (oznaczenia, rysunek) jest nad zakładkami.
- **Części zadania** – zadania z numerem typu 18.1 mają nad treścią przyciski wszystkich części (18.1, 18.2…); kliknięcie pokazuje wybraną część w miejscu tej karty (`sibsOf`, `showPart` w `src/app.js`). Tylko na liście zadań: tryb nauki i arkusz ich nie mają.
- **Drukowanie** – przycisk „Drukuj zadania”: arkusz CKE, losowy arkusz, zestaw z filtrów albo zadania zaznaczone na liście („Do wydruku”). Opcja „miejsce na obliczenia” dodaje kratkę, której wielkość zależy od punktów (`printPages` w `src/app.js`). Przy arkuszu można dodać na końcu kartę odpowiedzi (`answerCard`): kratki A–D i P/F, a dla zadań otwartych punkty. Wydruk można nazwać przed drukowaniem albo później („Zmień nazwę”); bez tego ma nazwę automatyczną. Ma też numer i zapisuje się w tej przeglądarce (`cke_prints_v1`, najwyżej 30); „Twoje wydruki” → „Rozwiązania” pokazuje na liście tylko jego zadania z numerami z kartki. Synchronizacja obejmuje listę wydruków.
- **Powiększanie rysunków** – kliknięcie rysunku w zadaniu otwiera go na całym ekranie, kolejne kliknięcie przybliża go bardziej w klikniętym miejscu (`bindImgZoom` w `src/app.js`). Na telefonie rysunek otwiera się na szerokość ekranu, a przybliża go dopiero kolejne dotknięcie albo dwa palce. Zamyka ✕, kliknięcie tła, Escape albo „Wstecz”.
- **Losowy arkusz** – w oknie „Rozwiąż arkusz” → „losowy” (`randomSheet` w `src/app.js`). Układ (kolejność, typy, punkty, działy) pochodzi z losowego arkusza formuły 2023 za 50 pkt, a zadania z różnych matur; bez zadań spoza podstawy 2023 i bez powtórek, rzadziej zadania już robione. Wzorem są tylko arkusze z przemieszanymi zadaniami: najwyżej `RAND_RUN` = 12 zamkniętych z rzędu. Źródło zadania widać dopiero w wyniku. W zapisie arkusza `k` to „poziom|losowy”.
- **Historia arkuszy** – przycisk „Historia arkuszy” w oknie „Rozwiąż arkusz”. Każdy ukończony arkusz zapisuje się w localStorage (`cke_exam_hist_v1`): data, % i punkty, zdany / niezdany (podstawa: próg 30 %, stała `PASS_PCT`; rozszerzenie bez progu). „Zobacz zadania” otwiera wynik z odpowiedziami (dobre / złe, można poprawić punkty). Na górze trend % kolejnych arkuszy, osobno dla poziomu podstawowego i rozszerzonego (dymek z wynikiem po najechaniu lub dotknięciu punktu).
- **Wynik dodany ręcznie** – „+ Dodaj wynik” w historii arkuszy: poziom, nazwa, punkty i maksimum (albo procent z 100), data. Wlicza się do trendu, można go poprawić i usunąć, synchronizuje się jak inne wpisy. Nazwa taka jak arkusz ze strony = wiersz także w tabeli z trudnością (`openMan`, `saveMan` w `src/app.js`).
- **Ocena AI zadań otwartych** – w trybie nauki i w arkuszu przy zadaniu otwartym jest pole „Twoje rozwiązanie” (obliczenia, do których udało się dojść), a przy dowodzie pole na dowód. W trybie nauki przycisk „Oceń z AI” pojawia się po niezaliczonym wyniku (przy dowodzie od razu). W arkuszu po „Zakończ i sprawdź” wszystkie niezaliczone zadania otwarte (bez luk) i dowody z treścią idą do AI (jeśli zasady są zaakceptowane; inaczej po naciśnięciu „Oceń z AI”). AI proponuje punkty (lista punktów działa dalej), wskazuje prawdopodobny błąd i pokazuje poprawne rozwiązanie od tego miejsca albo prowadzi do końca. Przyciski matematyczne (√, a/b, π…) wpisują do pola, w którym ostatnio był kursor – wyniku, rozwiązania, dowodu albo luki – i nie zabierają kursora z pola (na telefonie klawiatura się nie chowa). Komplet punktów AI może dać tylko za rozwiązanie pełne: gdy polecenie pyta o kilka wartości (np. b oraz c), a podano część, ocena to „niedokończone” i mniej niż maksimum (pilnuje tego też pośrednik). Brak obliczeń nie zeruje poprawnych wartości: strona sama sprawdza, ile wymaganych wartości z klucza podano w wyniku (`partialHits`, np. poprawne b z „b oraz c”), a pośrednik przyznaje co najmniej proporcjonalną część punktów (1 z 2 wartości przy 2 pkt = 1 pkt) i AI pokazuje, jak dojść do brakujących. Ocena zapisuje się w wyniku i w historii. Przed pierwszą oceną uczeń akceptuje zasady; bez tego nic nie jest wysyłane, także po arkuszu. Szczegóły: sekcja „Ocena AI (Cloudflare Workers AI)”.
- **Wynik arkusza w trakcie oceny AI** – dopóki AI ocenia zadania, zamiast sumy jest kółko, liczba ocenianych zadań i punkty za pozostałe (`scoreHTML`), a oceniane karty mają napis „AI ocenia…”. Gdy oceny nie ma (brak zgody, internetu, limitu albo ponad 90 s), pojawia się zwykły wynik z dopiskiem, że może być zaniżony. Zamknięcie wyniku w trakcie nie gubi punktów: trafiają do historii.
- **Synchronizacja między urządzeniami** – pierwsza pozycja w „Ustawieniach” (`syncButton`; gdy się nie udaje, przycisk „Ustawienia” ma „!”): jedno urządzenie dostaje kod, na drugim się go wpisuje (albo skanuje kod QR lub otwiera link `…/#sync=<kod>`). Postępy się sumują, potem zmiany przechodzą same. Szczegóły niżej.
- **Lista do powtórki** – każde zadanie sprawdzone w trybie nauki lub w arkuszu zapisuje ostatni wynik (`cke_results_v1`). Błędne trafiają do statusu „do powtórki” i pod przycisk „Powtórz błędne zadania (N)”; znikają po poprawnym rozwiązaniu albo po „Usuń z powtórki”.
- **Postęp w działach** – panel pod paskiem postępu pokazuje dla każdego działu zrobione/wszystkie i skuteczność (ostatnia próba). Dział z co najmniej 3 sprawdzonymi zadaniami i skutecznością poniżej 60% jest oznaczony jako słaby.
- **Ustawienia** – przycisk w lewym górnym rogu strony (`SET_DEF`, `SET_ROWS` w `src/app.js`, zapis `cke_ustawienia_v1` w localStorage, przechodzi przez synchronizację): automatyczne „Zrobione” po dobrej odpowiedzi w nauce / arkuszu, puste zadania z arkusza w powtórce, tylko niezrobione w „Ucz się”, zaliczanie przybliżeń, rozwiązanie od razu, podgląd wyniku, czas arkusza, automatyczna ocena AI, motyw i wielkość tekstu. Domyślne wartości nie zmieniają działania strony. Do tego:
  - **dzienny cel** (`cke_dni_v1`, przechodzi przez synchronizację: zadania z jednego dnia sumują się z urządzeń) – pasek, dni z rzędu i rekord (najdłuższa seria z zapisanej historii) u góry strony, plakietki za 3, 7, 14, 30, 60 i 100 dni (`BADGES` w `src/app.js`, zdobyte widać w ustawieniach); każde zadanie liczy się raz dziennie,
  - **zegar arkusza** – można go ukryć; pojawia się na ostatnie 15 minut (`CLOCK_LAST`). Arkusz całkiem bez limitu czasu wybiera się w oknie „Rozwiąż arkusz” (pole `nt` w zapisie arkusza),
  - **licznik dni** (poziom podstawowy / rozszerzony / ukryty) i **ramka aplikacji**,
  - **kopia zapasowa** – plik JSON (`backupMake`, `backupLoad`); wczytanie dodaje postęp do obecnego, z dwóch wersji zostaje nowsza. Nie ma w nim kodu synchronizacji,
  - **czyszczenie danych** (`CLEAR`) – osobno zrobione, powtórka, wyniki, historia i dzienny cel; przechodzi też przez synchronizację. Wyczyszczony wynik zadania to w synchronizacji `{n:0, t:0}`.
- **Podgląd wpisywanego wyniku** – pod polem „Odczytano: …” ze złożonym wzorem (`texAnswer`, `showPreview` w `src/app.js`), w nauce, arkuszu i lukach. Nie korzysta z poprawnej odpowiedzi, więc niczego nie zdradza. Na telefonie ma stałe miejsce (nie przesuwa przycisków), a przy lukach jest pod linią z luką. Nowy zapis w `tidyUser` / `normAns` dodaj też w `texToks`.
- **Sprawdzanie wyników otwartych** (`answerVerdict`: `"ok"`, `"near"` albo `""`):
  - „Prawie”: poprawnie zaokrąglony ułamek dziesiętny (co najmniej 2 miejsca po przecinku i 2 cyfry znaczące) zamiast wyniku dokładnego, np. `0,33` zamiast 1/3 (`nearNum`). W nauce zalicza zadanie, w arkuszu punktów nie dodaje – jest dopisek, a punkty ustawia AI albo uczeń. Gdy w bazie jest ułamek dziesiętny, liczy się tylko on;
  - przecinek bez spacji: `-3,3` przy dwóch wynikach to −3 i 3 (`readings`); liczby mieszane, `x1=…, x2=…`, `x=1 v x=2`, `<0;2>`, „4 pierwiastki z 3” (`tidyUser`);
  - kilka rozwiązań w dowolnej kolejności („x=2 lub x=-3” = „-3; 2”);
  - przedziały i ich sumy;
  - ułamki, przecinek dziesiętny, pierwiastki;
  - wzory funkcji i równania sprawdzane przez porównanie wartości („y=0,75x-0,75” = „y=3/4(x-1)”).

  Kolejność ma znaczenie tylko tam, gdzie zmienia sens: części „1. …; 2. …” i różne niewiadome bez etykiet. Gdy wynik nie zostanie rozpoznany, przycisk „To samo, tylko inny zapis – zaliczam” zalicza zadanie i usuwa je z powtórki; działa to też w arkuszu na czas.

## Zadania ułożone przez AI

Dla rzadkich umiejętności (mało zadań w arkuszach CKE) są zadania ułożone przez AI: `zadania_ai.json`. Strona trzyma je osobno od bazy (`AI_TASKS`, nie `TASKS`), więc **nie ma ich** na liście, w filtrach, licznikach, „Ucz się”, arkuszach ani powtórce. Pojawiają się tylko w „Podobnych zadaniach” i „Poćwicz podobne”, gdy dobrze pasujących zadań CKE jest mniej niż 3, zawsze z komunikatem, że zadanie ułożyła AI i może zawierać błędy.

**Przegląd i zatwierdzanie.** W edytorze (`?edit=1`) zadania AI są w „zgłoszone – otwarte” i w filtrze „ułożone przez AI”. Pole „Co zrobić z tym zadaniem?” ma trzy opcje: zostaw tylko w podobnych, dodaj do zwykłych zadań (`"stan": "glowna"`), usuń ze strony (`"stan": "usun"`). Decyzje i poprawki eksportuje się jak inne zmiany, do `fixes/fixes_NN.json`; nakłada je `build_site.py`. Zatwierdzone zadanie jest na liście, w filtrach i w „Ucz się”, z informacją o AI, ale nie wchodzi do arkuszy. Po ręcznej poprawce niezgodność ze sprawdzeniem jest tylko ostrzeżeniem. Edytor może otworzyć każdy, ale stronę zmienia dopiero push do repozytorium.

Poprawka albo nowe zadanie: zmień `zadania_ai.json`, a w `sprawdz_zadania_ai.py` dopisz obliczenie wyniku inną drogą niż w rozwiązaniu, potem `python build_site.py`. Budowa sama uruchamia sprawdzenie i przerywa się, gdy wynik, opcje albo równości w rozwiązaniu się nie zgadzają. Aby usunąć zadanie, usuń je z obu plików. Sprawdzenie nie ocenia, czy treść jest dobrze sformułowana ani czy dowód jest napisany poprawnie – to trzeba przeczytać.

## Prywatność

Okno „Prywatność” (`#prBg` w `src/template.html`) opisuje, co i dokąd jest wysyłane: ocena AI (Cloudflare Workers AI) i jej zasady, synchronizacja (Cloudflare), zgłoszenia (Web3Forms), GitHub Pages i jsDelivr. Otwiera je każdy przycisk z atrybutem `data-priv`. **Po zmianie wysyłanych danych lub dodaniu usługi popraw ten tekst.**

## Trudność arkuszy (0–100)

50 = przeciętny arkusz formuły 2023, osobno dla podstawy i rozszerzenia; formuła 2015 jest na tej samej skali. Widać ją w arkuszu przy pierwszym zadaniu, pod wynikiem i w tabeli w historii.

- `wyniki_cke.json` – procent punktów za każde zadanie ze sprawozdań CKE (termin główny 2020–2026), `licz_trudnosc.py` – metoda i obliczenia, `trudnosc.json` – wynik.
- Po dodaniu arkusza: `python clean_tasks.py && python licz_trudnosc.py && python build_site.py`. `--sprawdz` pokazuje, jak model przewiduje lata, których nie widział.
- To szacunek: trudność pojedynczych zadań model odtwarza przyzwoicie (korelacja ok. 0,65), ale średnich całych arkuszy nie da się nim potwierdzić, bo zależą też od rocznika. Błąd trudności arkusza: typowo ok. ±10 punktów, do ok. ±15 (podany w wyjaśnieniu na stronie; liczy go `--sprawdz`).

## Zadania prywatne

Strona może pokazać dodatkowe zadania z pliku JSON wczytanego przez użytkownika: adres z `#prywatne` albo `#prywatne` wpisane w wyszukiwarkę. Plik zostaje w `localStorage` tej przeglądarki (`cke_prywatne_v1`); na innym urządzeniu trzeba wczytać go osobno. Inni widzą stronę bez zmian.

- Format: `{"zadania": [...]}`, pola jak w `tasks.json`, id od `pryw-`, bez rysunków. Nowy plik zastępuje poprzedni.
- „Zgłoś błąd” i edytor ich nie obejmują. Treść jest wysyłana tylko przy ocenie AI (Cloudflare Workers AI, po akceptacji zasad). Synchronizacja przesyła id, wyniki, nazwę arkusza i wpisane odpowiedzi.
- Repozytorium jest publiczne: takich plików nie wolno do niego dodawać (`build_site.py` odrzuca id `pryw-…`).

## Licznik do matury

Pod tytułem strony jest licznik dni do matury z matematyki. Daty ustawiają stałe `MATURA_DATE` (poziom podstawowy, teraz `[2027,5,5]`) i `MATURA_ROZ` (rozszerzony, `[2027,5,11]`) w `src/app.js`. Na 30 dni przed maturą liczba robi się czerwona, w dniu matury licznik pokazuje „Dziś matura – powodzenia!”, a następnego dnia znika. **Po maturze ustaw obie daty na kolejny rok** i przebuduj stronę. Licznik nie ma zegara: przelicza się przy otwarciu strony i po powrocie do aplikacji.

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
- **Mniej mierzenia.** Czcionkę MathJax mierzy raz, a nie przy każdej karcie (`cacheMetrics`). Czy wzór mieści się w karcie, strona sprawdza tylko przy wzorach, które mogą być za szerokie (`mayOverflow`: szacunek z szerokości SVG).
- **Rysunki do ok. 800 px szerokości.** Telefon pokazuje je na ok. 340 px, a pamięć zajmuje cały rozmiar pliku. Nowe rysunki do `fixes/img/` zapisuj w tej szerokości.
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

- Przesyłane: zrobione zadania, wyniki i „do powtórki”, historia arkuszy z odpowiedziami i rozwiązaniami, lista wydruków (klucz `p:` + skrót listy zadań, więc ten sam numer z dwóch urządzeń nie jest konfliktem), ustawienia (`s:<nazwa>`; oprócz motywu i wielkości tekstu – `SET_LOCAL`), dni dziennego celu (`g:<data>`), a z nich seria, rekord i plakietki. Nie: rozpoczęty arkusz, filtry, akceptacja zasad oceny AI, dane edytora.
- Konflikt: dla każdego zadania, arkusza i ustawienia osobno wygrywa późniejsza zmiana. Dni celu są łączone (`mergeDay` na serwerze, `dayMerge` na stronie): to samo zadanie zrobione na dwóch urządzeniach liczy się raz. Ustawienie, którego nikt nie zmieniał, nie nadpisuje wybranego na innym urządzeniu. Przy łączeniu nic nie ginie – zadanie zrobione na jednym z urządzeń jest zrobione na obu.
- Zmiany czekają w kolejce (`cke_sync_q_v1`), więc działa też bez internetu. Wysyłka: start, 4 s po zmianie, wyjście i powrót do karty, odzyskanie sieci.
- Limity: `LIMIT_SYNC_IP` i `LIMIT_SYNC_NEW` w `wrangler.toml`, 20 MB na kod. Dane nieużywane przez rok kasują się same.
- Wdrożenie: **najpierw** `npx wrangler deploy` w `ai-worker/`, potem strona. Pole `p` odpowiedzi serwera mówi, co on zna (1 – wydruki, 2 – także ustawienia i dni); strona nie wysyła reszty, a po wdrożeniu serwera dosyła ją sama (`syncMore`).
- Kod QR w oknie synchronizacji zawiera ten sam link; rysuje go `qrMatrix` w `src/app.js`, bez zewnętrznej usługi. Na iPhonie link otwiera Safari, a nie zainstalowaną aplikację – tam kod trzeba przepisać.

## Ocena AI (Cloudflare Workers AI)

Strona wysyła zadania do `ai-worker/` (Cloudflare Worker, adres w stałej `AI_URL` w `src/app.js`), a ten ocenia je modelem `@cf/openai/gpt-oss-120b` w Workers AI. Nie ma żadnych kluczy: model jest podpięty przez `[ai]` w `wrangler.toml`.

| Plik | Co robi |
|------|---------|
| `ai-worker/src/index.js` | `POST /ocen` (ocena), `GET /limity` (czy pula nie jest pusta), wspólny limit (Durable Object) |
| `ai-worker/src/ocena.js` | polecenie dla modelu, schemat odpowiedzi, porządkowanie wyniku, ceny w neuronach |
| `ai-worker/wrangler.toml` | model (`MODEL`), limity, dozwolone adresy strony |
| `ai-worker/test/` | rozwiązania „uczniów” ze znaną oceną i skrypt, który je sprawdza |

- **Limit jest wspólny dla wszystkich**, bez limitów na osobę. Darmowy plan daje 10 000 neuronów na dobę (reset 00:00 UTC, czyli 1:00 zimą i 2:00 latem); Worker przestaje oceniać przy `LIMIT_NEURONS` = 9500. Jedna ocena to ok. 90 neuronów, więc starcza na ok. 100 zadań dziennie; arkusz zużywa tyle, ile ma ocenianych zadań. Licznik bierze rzeczywiste zużycie z odpowiedzi modelu. Po wyczerpaniu strona wyłącza przyciski i podaje godzinę odnowienia.
- Bez limitu na osobę jeden użytkownik może zużyć całą dzienną pulę.
- Licznik Workera jest przybliżony: 25.12.2026 w testach Cloudflare odmówił już przy ok. 7100 neuronach według naszego licznika (były wtedy przekroczenia czasu i dwa osobne liczniki). Po odmowie Cloudflare ocena jest wyłączona na 30 minut, potem Worker próbuje znowu.
- Każde zadanie to osobne zapytanie do modelu. Gdy część się nie uda, przy reszcie zostaje przycisk „Oceń z AI”. Ta sama treść wysłana ponownie w ciągu 15 min (np. po utracie zasięgu) dostaje zapamiętaną ocenę bez zużycia limitu.
- Zmiana modelu: `MODEL` w `wrangler.toml` i cena w `CENY` (`src/ocena.js`), nazwa modelu w `src/app.js` i `src/template.html`, licencja modelu, a potem test jakości. Modele bywają wycofywane – [lista zmian](https://developers.cloudflare.com/workers-ai/changelog/).
- Test lokalny: w `ai-worker/` `npx wrangler dev`, strona pod `http://localhost:8000/?ai=local`. Test jakości: `node test/ocena.mjs` (opis w pliku). **Oba zużywają prawdziwy dzienny limit.**
- Wdrożenie: w `ai-worker/` `npm install` (raz), `npx wrangler deploy`, zaraz potem strona (stara strona działa z nowym Workerem, ale jej tekst prywatności mówi jeszcze o Gemini). Logi: `npx wrangler tail`.

### Statystyki AI (panel administratora)

W edytorze (`?edit=1`) przycisk „Statystyki AI”: tabela dzisiejszego zużycia puli i wykres liczby ocen według dnia (7 / 30 / 90 dni) z tabelą dni.

- **Zabezpieczenie:** dane wydaje tylko Worker (`GET /admin/statystyki`) po podaniu hasła z sekretu `ADMIN_KEY`. Kod strony jest publiczny, więc sam edytor i przycisk zobaczy każdy, kto zna adres, ale bez hasła nie dostanie danych. Edytor zmienia tylko dane we własnej przeglądarce.
- **Ustawienie hasła** (co najmniej 16 znaków, najlepiej losowe z menedżera haseł): w `ai-worker/` `npx wrangler secret put ADMIN_KEY`. To samo polecenie zmienia hasło. Bez niego statystyki są wyłączone. Lokalnie: wiersz `ADMIN_KEY=…` w `.dev.vars`. Nigdy nie wpisuj hasła do repozytorium.
- 10 błędnych prób z jednego adresu IP blokuje go na 15 minut. Hasło jest pamiętane do zamknięcia karty albo „Wyloguj”.
- Statystyki zbierają się od wdrożenia: same liczby na dzień (UTC), bez danych o użytkownikach. `wrangler dev` ma osobny licznik, więc jego zużycia tu nie widać, choć schodzi z tej samej puli konta.

### Wymagania regulaminów

Sprawdzone 25.12.2026: [umowa Cloudflare](https://www.cloudflare.com/terms/), [warunki Developer Platform](https://www.cloudflare.com/service-specific-terms-developer-platform/), [AI Services Acceptable Use Policy](https://www.cloudflare.com/service-specific-terms-other-terms/#cloudflare-ai-services-acceptable-use-policy), [DPA](https://www.cloudflare.com/cloudflare-customer-dpa/), [dane w Workers AI](https://developers.cloudflare.com/workers-ai/platform/data-usage/), licencja gpt-oss-120b (Apache 2.0). To nie jest porada prawna.

| Wymaganie | Jak jest spełnione |
|---|---|
| Aplikacja ma własne zasady z ograniczeniami i informacją o AI (AI Policy 6.4) | okno `#aiBg` przed pierwszą oceną (z obowiązkowym potwierdzeniem: ukończone 16 lat albo zgoda rodzica) i „Zasady oceny AI” w oknie „Prywatność” – po istotnej zmianie zwiększ `AI_OK_VER` |
| Informacja, że ocenia AI (5.1, art. 50 AI Act) | przy polu, w zasadach i pod każdą oceną |
| Podstawa prawna i informacja o danych (6.3) | zgoda, którą można wycofać; bez identyfikatora urządzenia; treść nie trafia do logów |
| AI nie podejmuje istotnych decyzji o ludziach, także w edukacji (4.1) | tylko samodzielna nauka, zakaz wystawiania stopni, punkty można zmienić ręcznie |
| Bez obchodzenia limitów (umowa 2.2.1 c, AI Policy 6.5.2) | jedno konto; nie zakładaj kolejnych, żeby zwiększyć darmową pulę |
| Bez „jailbreaków” i testów ataków na model bez zgody Cloudflare (6.5.2) | w `test/` są tylko zwykłe rozwiązania |
