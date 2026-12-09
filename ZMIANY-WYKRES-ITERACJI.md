# Zmiany: wykres w „Iteracje i postęp"

Gałąź: `przeprojektowanie-ui`. Zmiana dotyczy tylko rysowania wykresu „Wykorzystanie warunków w kolejnych iteracjach" (zakładka „Wykres postępu"). Nie zmienia danych, ocen ani obliczeń.

## Problem

Gdy kilka warunków ma podobne wykorzystanie (np. przesuw 93,5%, nośność 89,1%, trzon 86,4%), linie, punkty i podpisy po prawej nakładały się na siebie, a wszystkie punkty były takimi samymi kółkami. Wykres był nieczytelny.

## Co zmieniono

### 1. Czytelność wspólnego wykresu
- **Podpisy na końcu linii** (np. „Przesuw 93,5%") są rozsunięte w pionie o co najmniej 16 px, więc się nie nakładają. Mają kolor swojej linii i pogrubienie.
- **Kształt punktu i styl linii** różnią się dla każdego warunku (kółko, kwadrat, trójkąt, romb, zaokrąglony kwadrat; linia ciągła, kreskowana, kropkowana). Warunków nie rozróżnia już tylko kolor.

### 2. Przełącznik „Jeden wykres" / „Osobne wykresy"
- Nowy przełącznik nad wykresem.
- **Osobne wykresy:** pięć małych wykresów, po jednym na warunek. Wszystkie mają tę samą skalę, pas celu 75–95% i linię 100%. Tytuł pokazuje ostatnią wartość, np. „Przesuw 93,5%". Pod wykresami jest lista iteracji z numerami użytymi na osi.
- **Pobierz PNG:** w widoku osobnych wykresów przycisk z listą pięciu warunków pozwala zapisać wybrany wykres jako PNG (np. `wykorzystanie-przesuw.png`, podwójna rozdzielczość, tło zgodne z motywem).

### 3. Objaśnienie pasów pod wykresem (oba widoki)
- **Zielone pole — cel 75–95%:** zakres, w którym warunek jest bezpieczny i nie ma zbędnego zapasu materiału. Ikona ⓘ wyjaśnia, co znaczy wynik poniżej 75% i powyżej 95%.
- **Czerwona linia — granica 100%:** powyżej niej warunek jest niespełniony.

## Zmienione pliki (`frontend/src/components/charts`)

- `progressCharts.tsx` — `IterationLines`: przełącznik widoków, osobne wykresy, rozsuwanie podpisów, kształty punktów i style linii, legenda pasów, pobieranie PNG (`downloadPng`).
- `Chart.tsx` — `Chart` przyjmuje opcjonalny `onReady`, który zwraca instancję wykresu (potrzebne do pobierania obrazu).

## Jak sprawdzić

```powershell
cd frontend
npm run lint
npm run build
npm run dev
```

W aplikacji wczytaj co najmniej dwa raporty (np. `przyklady/kontrolne/kontrola-q-plus.pdf` i `kontrola-q-minus.pdf`), dołącz drugi jako iterację i wejdź w „Iteracje i postęp → Wykres postępu". Przełącz widok i sprawdź przycisk „Pobierz PNG".

## Czego ta zmiana nie obejmuje

- Przy dwóch iteracjach linie są poziome i mało wnoszą. Lepszy byłby widok „przed → po"; nie jest zrobiony.
- Nie sprawdzano wykresu dla dużej liczby iteracji ani na telefonie.
- PNG powstaje z rysunku SVG, więc litery mogą mieć czcionkę systemową zamiast czcionki aplikacji.
- Ikona zapisu w prawym górnym rogu widoku „Jeden wykres" jest bez zmian i nie była sprawdzana.
