# GEO5 Analyzer — aplikacja

Asystent projektanta ściany kątowej. Odczytuje raport PDF z GEO5 („Ściana kątowa”), liczy wykorzystanie pięciu warunków, ocenia projekt według reguł R1–R10 i A1–A5 oraz podpowiada, co zmienić w kolejnym przebiegu.

Stack: React + TypeScript + Vite, Tailwind CSS v4, shadcn/ui (Radix), ECharts, PDF.js. Wszystko działa w przeglądarce — dane zapisują się lokalnie (localStorage, pliki PDF w IndexedDB).

## Uruchomienie

```bash
npm install
npm run dev
```

Build produkcyjny: `npm run build` (wynik w `dist/`).

Wersja do wysłania zespołowi: `npm run build:single` — tworzy `../release/GEO5-Analyzer.html`, jeden plik, który działa po otwarciu dwuklikiem (bez Node.js i serwera).

## Test parsera na raporcie

```bash
npm run check-report -- ścieżka/do/raportu.pdf
```

Wypisuje odczytane dane, pięć wykorzystań ze stronami źródłowymi, ranking, rozrzut, aktywne reguły i strategię.

## Jak liczone jest wykorzystanie

| Warunek | Wzór | Wartości z raportu |
|---|---|---|
| Obrót | M_ovr / M_res | „Sprawdzenie na obrót” |
| Przesuw | H_act / H_res | „Sprawdzenie na przesuw” |
| Nośność podłoża | σ / R_d | „Sprawdzenie nośności podstawy fundamentu” |
| Wymiarowanie trzonu | max(M_Ed / M_Rd, V_Ed / V_Rd) | „Sprawdzenie trzonu” |
| Stateczność ogólna | wynik GEO5 | „Wykorzystanie” w analizie stateczności |

Decyduje największa wartość ze wszystkich kombinacji obciążeń.

## Struktura

- `src/lib/parser.ts` — odczyt raportu GEO5 (M3B)
- `src/lib/analysis.ts` — analiza M5–M24, reguły, strategia, porównanie, wrażliwość
- `src/lib/conditions.ts` — opisy warunków i skala interpretacji
- `src/views/` — ekrany aplikacji
- `src/components/ui/` — komponenty shadcn/ui
