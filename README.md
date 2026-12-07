# GEO5 Analyzer

Aplikacja do oceny żelbetowej ściany kątowej policzonej w GEO5 (moduł „Ściana kątowa”). Projekt semestralny z Geotechniki w budownictwie (GTwB).

GEO5 liczy konstrukcję. Analyzer czyta raport PDF z GEO5, ocenia pięć warunków i podpowiada, co zmienić w następnym przeliczeniu. Celem jest projekt bezpieczny i nieprzewymiarowany: wykorzystanie każdego warunku w paśmie **75–95%**.

## Co robi

| Ekran | Do czego służy |
|---|---|
| **1. Raporty** | Wczytanie PDF z GEO5 (lub ręczne wpisanie wyników). Program odczytuje pięć wyników, geometrię, grunty, wodę i obciążenia. Przy każdej liczbie podaje stronę PDF, z której pochodzi. |
| **2. Wyniki** | Wykorzystanie obrotu, przesuwu, nośności podłoża, wymiarowania trzonu i stateczności ogólnej. Zapas do 100%, ranking, warunek ograniczający, największa rezerwa i rozrzut. |
| **3. Optymalizacja** | Reguły R1–R10 z wytycznych i pięć reguł własnych (A1–A5). Podpowiedź, które pole w GEO5 zmienić w kolejnej próbie, ze zrzutem ekranu GEO5. |
| **4. Porównanie** | Zestawienie wariantu A i B po zmianie: co się poprawiło, co pogorszyło, czy wszystkie warunki nadal są spełnione. |
| **Wrażliwość** | Seria raportów ze zmianą jednego parametru (kąt tarcia zasypki, poziom wody, obciążenie naziomu) i ranking wpływu na pięć warunków. |

## Sprawdzane warunki

Dla każdego wariantu ściany program ocenia pięć warunków z raportu GEO5. Wykorzystanie `u` to stosunek oddziaływania do nośności w procentach. Zapas do 100% to `100 − u`.

| Warunek | Stan graniczny | Co sprawdza | Wykorzystanie |
|---|---|---|---|
| **Obrót** | EQU · cała ściana | Czy ściana nie obróci się wokół krawędzi palca. Moment utrzymujący to ciężar ściany i gruntu na odsadzce oraz pionowa składowa parcia. Moment obracający to parcie czynne, parcie wody i obciążenie naziomu. | `M_ovr / M_res` (moment obracający ÷ moment utrzymujący) |
| **Przesuw** | GEO · cała ściana | Czy ściana nie przesunie się po podłożu. Siłę utrzymującą daje tarcie (i spójność) w podstawie fundamentu. Siła przesuwająca to suma poziomych składowych parcia gruntu, wody i obciążenia naziomu. | `H_act / H_res` (siła przesuwająca ÷ siła utrzymująca) |
| **Nośność podłoża** | GEO · podłoże pod fundamentem | Czy naprężenie w poziomie posadowienia nie przekracza obliczeniowej nośności podłoża. GEO5 osobno sprawdza mimośród siły normalnej. | `σ / R_d` (naprężenie w podstawie ÷ nośność obliczeniowa) |
| **Wymiarowanie trzonu** | STR · przekrój żelbetowy | Nośność przekroju roboczego trzonu wg EN 1992-1-1: zginanie, ścinanie, minimalny stopień zbrojenia i położenie osi obojętnej. | `max(M_Ed / M_Rd, V_Ed / V_Rd)` (większe z: zginanie, ścinanie) |
| **Stateczność ogólna** | GEO · zbocze z konstrukcją | Stateczność zbocza razem ze ścianą dla najniekorzystniejszej powierzchni poślizgu (np. metodą Bishopa). | `M_a / M_p` (moment przesuwający ÷ moment utrzymujący, wynik GEO5) |

Gdy raport zawiera kilka faz, kombinacji, analiz lub przekrojów, decyduje przypadek z największym wykorzystaniem. Program pokazuje, który to przypadek i na której stronie PDF się znajduje.

### Przedziały wykorzystania

| Wykorzystanie | Ocena | Reguła |
|---|---|---|
| `u < 60%` | Silne przewymiarowanie | R3 |
| `60% ≤ u < 75%` | Umiarkowane przewymiarowanie | R4 |
| `75% ≤ u < 95%` | Zakres docelowy | R5 |
| `95% ≤ u ≤ 100%` | Blisko granicy spełnienia | R2 |
| `u > 100%` | Warunek niespełniony | R1 |

Pozostałe reguły oceniają cały zestaw: warunek ograniczający (R6), największą rezerwę (R7), rozrzut powyżej 30 p.p. (R8), wszystkie pięć warunków w zakresie docelowym (R9) oraz jednoczesne wyniki powyżej 90% i poniżej 60% (R10). Reguły własne A1–A5 podpowiadają konkretne zmiany: ząb pod stopą, szerszą stopę, grubszy trzon, lżejszą zasypkę i cieńszy trzon.

## Moduły M1–M24

Wytyczne projektu (slajdy 9–19) dzielą wymagania na 24 moduły. Poniżej każdy moduł po kolei: co oznacza i gdzie jest w aplikacji. Szczegółowe kryteria odbioru są w [plan-projektu/02-wymagania-na-5.md](plan-projektu/02-wymagania-na-5.md).

### A. Dane projektu

| Moduł | Co oznacza | Gdzie w aplikacji |
|---|---|---|
| **M1 Metadane** | Zapis nazwy projektu, autorów, daty i nazwy wariantu. | Raporty, edycja wariantu |
| **M2 Geometria** | Zapis wymiarów ściany: wysokość, szerokość podstawy, pięta, palec, grubość trzonu (z jednostkami). Wymiary są widoczne przy porównaniu wariantów. | Raporty, Wyniki, Porównanie |
| **M3A Wprowadzanie ręczne** | Wpisanie pięciu wykorzystań z klawiatury, bez PDF. Dalej działa pełna analiza. | Raporty → „Wpisz wyniki ręcznie” |
| **M3B Odczyt PDF** | Automatyczne odczytanie pięciu wyników z raportu GEO5. Przy każdej wartości widać stronę PDF i można ją sprawdzić. | Raporty → Wczytaj raport |
| **M4 Walidacja** | Wykrywanie braków, złych jednostek, wartości ujemnych i niejednoznacznych odczytów. Wynik powyżej 100% to przekroczenie, a nie błąd danych. | Wyniki, lista problemów z odczytem |

### B. Analiza wyników

| Moduł | Co oznacza | Gdzie w aplikacji |
|---|---|---|
| **M5 Ocena spełnienia** | Czy każdy warunek i cały zestaw są spełnione. Jedno przekroczenie 100% wystarcza, żeby wariant był niespełniony. Sprzeczność z werdyktem GEO5 wymaga sprawdzenia. | Wyniki |
| **M6 Wykorzystanie** | Wykorzystanie w procentach dla każdego z pięciu warunków. | Wyniki |
| **M7 Zapas** | `100 − wykorzystanie` w punktach procentowych (p.p.). Wartość ujemna pokazuje, o ile warunek jest przekroczony. | Wyniki |
| **M8 Ranking** | Warunki ułożone od największego do najmniejszego wykorzystania. | Wyniki |
| **M9 Warunek ograniczający** | Warunek z najwyższym wykorzystaniem, czyli ten, który ogranicza projekt. W modelu referencyjnym: przesuw 93,5%. | Wyniki |
| **M10 Największa rezerwa** | Warunek z najniższym wykorzystaniem, czyli tam, gdzie jest najwięcej zapasu. W modelu referencyjnym: obrót 47,6%. | Wyniki |

### C. Ocena jakości i wizualizacja

| Moduł | Co oznacza | Gdzie w aplikacji |
|---|---|---|
| **M11 Cel** | Zakres docelowy 75–95% z wytycznych. | Wyniki, wykres |
| **M12 Odchylenia** | O ile wynik jest poza zakresem docelowym. Przykład: obrót 27,4 p.p. poniżej 75%. | Wyniki |
| **M13 Rozrzut** | `największe u − najmniejsze u`. W modelu referencyjnym 45,9 p.p. Powyżej 30 p.p. włącza się reguła R8. | Wyniki |
| **M14 Macierz stanu** | Jedna tabela z pięcioma warunkami: wykorzystanie, zapas, odchylenie od celu i status. | Wyniki |
| **M15 Wykres słupkowy** | Pięć słupków z wartościami i liniami 60%, 75%, 95% i 100%. Skala obejmuje też wyniki powyżej 100%. | Wyniki |

### D. Reguły i ostrzeżenia

| Moduł | Co oznacza | Gdzie w aplikacji |
|---|---|---|
| **M16 Przewymiarowanie** | Wskazanie warunków z dużą (R3) lub umiarkowaną (R4) rezerwą. | Wyniki, Optymalizacja |
| **M17 Ostrzeżenia** | Ostrzeżenia o przekroczeniu, bliskości granicy, dużej rezerwie i dużym rozrzucie. Przekroczenie ma pierwszeństwo. | Wyniki, Optymalizacja |
| **M18 Baza reguł** | Dziesięć reguł prowadzącego (R1–R10) i pięć własnych (A1–A5) z uzasadnieniem. Reguły własne dotyczą zmiany geometrii lub materiału. | Optymalizacja |

### E. Następny przebieg i porównanie

| Moduł | Co oznacza | Gdzie w aplikacji |
|---|---|---|
| **M19 Strategia** | Propozycja następnej próby w GEO5: co zmienić, dlaczego i co sprawdzić po przeliczeniu. Łączy warunek ograniczający, największą rezerwę i aktywne reguły. | Optymalizacja |
| **M20 Skuteczność iteracji** | Porównanie wariantu A i B po zmianie: różnice pięciu wyników w p.p., zapas, rozrzut i wniosek, czy zmiana pomogła. | Porównanie |

### F. Analiza wrażliwości

Każda próba zmienia w GEO5 tylko jeden parametr względem modelu nominalnego.

| Moduł | Co oznacza | Próby dla modelu referencyjnego |
|---|---|---|
| **M21 Kąt tarcia φ** | Wpływ kąta tarcia wewnętrznego gruntu zasypki na pięć warunków. | φ = 28° → 26° i 30° |
| **M22 Poziom wody** | Wpływ poziomu wody gruntowej za ścianą. | głębokość 2 m → 1 m (woda wyżej) i 3 m (niżej) |
| **M23 Obciążenie naziomu** | Wpływ obciążenia na terenie za ścianą (pas „Parking”), ±20%. | q = 10 kPa → 8 kPa i 12 kPa |
| **M24 Ranking wpływu** | Który parametr najmocniej zmienia wyniki i na który warunek działa najsilniej. | ranking z prób M21–M23 |

Wszystkie moduły M21–M24 są w zakładce Wrażliwość.

### Moduły a ocena

| Ocena | Wymagane moduły |
|---|---|
| 3,0 | M1–M12 (z ręcznym M3A) i M15 |
| 3,5 | dodatkowo M13–M14 |
| 4,0 | dodatkowo M16–M18 i reguły R1–R10 |
| 4,5 | dodatkowo M19–M20 |
| 5,0 | dodatkowo M3B, M21–M24 i co najmniej pięć reguł własnych |

## Uwagi do odczytu

Jeśli w raporcie brakuje danych albo liczby przeczą werdyktowi GEO5, program to zgłasza i wskazuje miejsce w PDF zamiast zgadywać wynik.

Punkt kontrolny dla raportu referencyjnego `przyklady/20.11-JK.pdf`: obrót 47,6%, przesuw 93,5%, nośność podłoża 89,1%, trzon 86,4%, stateczność ogólna 69,0%.

## Uruchomienie

Gotowa aplikacja to jeden plik: **`release/GEO5-Analyzer.html`**. Otwórz go w przeglądarce. Działa offline, bez instalacji i bez serwera. Dane zostają w przeglądarce. Do przeniesienia na inny komputer służy eksport JSON w Ustawieniach.

Praca nad kodem (Node.js 24 z npm):

```bash
cd frontend
npm ci
npm run dev
```

Testy i budowanie wydania:

```bash
npm run test:parser
npm run test:decisions
npm run test:advice
npm run test:comparison
npm run test:sensitivity -- ../przyklady/20.11-JK.pdf
npm run check-report -- ../przyklady/20.11-JK.pdf
npm run lint
npm run build:single   # tworzy release/GEO5-Analyzer.html
```

Test w przeglądarce (Python 3 i Playwright): `python -X utf8 proby/test_ui.py all release/GEO5-Analyzer.html`. Szczegóły w [START-TUTAJ.txt](START-TUTAJ.txt).

## Struktura

| Katalog / plik | Zawartość |
|---|---|
| `frontend/src/lib/parser.ts` | Odczyt raportu PDF: fazy, kombinacje, przekroje, wyniki. |
| `frontend/src/lib/analysis.ts` | Progi, ranking, reguły R1–R10 i A1–A5, plan następnej próby, wrażliwość. |
| `frontend/src/lib/wallAdvice.ts`, `dimensioningAdvice.ts`, `reserveReview.ts` | Rady dotyczące geometrii, zbrojenia i rezerw. |
| `frontend/src/lib/geo5Controls.ts` | Ścieżki i nazwy pól w GEO5. |
| `frontend/src/views`, `frontend/src/components` | Ekrany aplikacji. |
| `frontend/scripts`, `frontend/tests`, `proby/` | Testy regresyjne i protokoły odbioru. |
| `przyklady/` | Raport referencyjny i 19 plików kontrolnych (braki, konflikty, warianty). |
| `plan-projektu/` | Założenia projektu, wymagania M1–M24, reguły eksperckie, harmonogram. |
| [PLAN-PRAC.txt](PLAN-PRAC.txt) | Stan modułów i lista zadań przed oddaniem. |

Stos: React, TypeScript, Vite, Tailwind CSS, pdf.js. Całość działa w przeglądarce.

## Stan

Moduły M1–M20 są potwierdzone na modelu referencyjnym. M21–M24 (wrażliwość) mają implementację i testy programu, ale czekają na serię przeliczeń w GEO5 (zob. PLAN-PRAC.txt, punkt 2).

Wnioski i podpowiedzi programu wymagają weryfikacji przez inżyniera i ponownego przeliczenia w GEO5.
