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
