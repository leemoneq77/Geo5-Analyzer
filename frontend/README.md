# GEO5 Analyzer

Lokalna aplikacja React i TypeScript służy do interpretacji polskich raportów PDF z GEO5 dla ściany kątowej. Wczytuje pięć sprawdzeń, pokazuje liczby z odpowiednimi stronami PDF, opisuje przypadek decydujący, porównuje warianty i rozpoznaje kontrolowane zmiany parametrów. Wykorzystania wyliczone z par działania i oporu zachowują precyzję do decyzji o przekroczeniu. Dla stateczności ogólnej aplikacja czyta wykorzystanie podane przez GEO5.

## Otwieranie i budowa

W Eksploratorze Windows otwórz dwuklikiem `release/GEO5-Analyzer.html`. W zakładce **Raporty** wybierz PDF-y, które chcesz porównać. Aplikacja działa bez serwera i połączenia z internetem. Dane są przechowywane lokalnie w profilu przeglądarki. Wyniki są zapisywane jako odrębne rekordy, a dokumenty PDF w IndexedDB. Eksport JSON z ustawień zawiera dane projektu. Zachowaj również oryginalne PDF-y.

Do zbudowania wersji ze źródeł potrzebny jest Node.js (kompilację tego wydania wykonano na wersji 24). Uruchom polecenia w katalogu frontend.

```bash
npm ci
npm run build:single
```

Powstaje plik `../release/GEO5-Analyzer.html` z osadzonym kodem, fontami, stylami i silnikiem PDF. Do pracy nad źródłami możesz uruchomić `npm run dev`.

## Powtórzenie prób

W rozpakowanym ZIP-ie, w katalogu frontend, wykonaj poniższe polecenia.

```bash
npm run test:parser
npm run test:decisions
npm run check-report -- ../przyklady/20.11-JK.pdf
npm run test:sensitivity -- ../przyklady/20.11-JK.pdf
```

Polecenia sprawdzają kolejno parser, reguły oceny i porównania A/B, odczyt rzeczywistego PDF oraz klasyfikację zmian w wariantach opartych na jego danych. Wyniki prób wydania i opis materiałów kontrolnych są w katalogu proby.

### Próby odbioru etapu 1 w przeglądarce

1. W **Porównaniu** wybierz jako A `Dwie-fazy-i-przekroje.pdf`, a jako B `20.11-JK.pdf`. Rozwiń wspólne przypadki trzonu i zamień A z B. Przekrój 3,60 m jest wspólny. Przekrój 2,40 m ze zginaniem 120% występuje tylko po jednej stronie.
2. Wczytaj `20.11-JK.pdf` i `phi-plus.pdf`. We **Wrażliwości** wybierz pierwszy raport jako nominalny. W **Raportach** wybierz **Akcje → Edytuj** przy `phi-plus`, wpisz 35% dla przesuwu, podaj autora i powód, po czym zapisz. Różnica PDF wynosi −4,997 p.p. Wpis użytkownika daje −58,498 p.p. i wyłącza tę komórkę z rankingu.
3. Wczytaj pliki `Parking-q-brak.pdf` i `Parking-q-zero.pdf` z katalogu `przyklady/kontrolne`. W **Wynikach** pierwszy raport oznacza q do sprawdzenia na stronie 3. Drugi zawiera 0 kPa. W obu x wynosi 0 m, a długość 5 m.

## Główne pliki

- `src/lib/store.ts` przechowuje warianty i synchronizuje karty.
- `src/lib/parser.ts` wiąże odczyty z analizą, kombinacją, przekrojem oraz stroną.
- `src/components/ReadReview.tsx` i `CaseExplanation.tsx` przedstawiają odczyt i uzasadnienie.
- `src/lib/analysis.ts` i `scenarioReview.ts` odpowiadają za ocenę, porównanie oraz analizę wrażliwości.
- `src/views` zawiera ekrany dostępne w menu aplikacji.
