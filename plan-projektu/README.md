# GEO5 Analyzer

Plan projektu semestralnego z geotechniki w budownictwie dla czteroosobowego zespołu. Celem jest przygotowanie aplikacji webowej spełniającej **pełny zakres wymagań na ocenę 5,0**.

Wczytujemy wyniki ściany kątowej policzonej w GEO5, pokazujemy, który warunek ogranicza projekt, proponujemy zmianę do sprawdzenia i porównujemy wynik po ponownym przeliczeniu.

## Od czego zacząć

| Plik | Do czego służy |
|---|---|
| [01. Plan dla prowadzącego](01-plan-dla-prowadzacego.md) | Krótki opis do wysłania lub przedstawienia na zajęciach. Wyjaśnia, po co powstaje aplikacja i co pokażemy. |
| [02. Wymagania na 5,0](02-wymagania-na-5.md) | Lista wszystkich modułów M1–M24 z prostym kryterium odbioru każdego z nich. |
| [03. Reguły eksperckie](03-reguly-eksperckie.md) | Dziesięć reguł z PDF-u, pięć własnych propozycji oraz sposób ich uzasadnienia i testowania. |
| [04. Aplikacja i technologia](04-aplikacja-i-technologia.md) | Ekrany, format danych, wybrany stack React i Python, VPS oraz dodatkowa funkcja AI. |
| [05. Podział pracy i harmonogram](05-podzial-pracy-i-harmonogram.md) | Zadania dla czterech osób, wyniki kolejnych bloków i lista materiałów do oddania. |
| [06. Przebiegi GEO5, testy i obrona](06-przebiegi-testy-i-obrona.md) | Plan obliczeń w GEO5, oczekiwane wyniki referencyjne, przypadki testowe i scenariusz obrony. |

## Cztery pojęcia, które porządkują pracę

| Pojęcie | Co oznacza w projekcie |
|---|---|
| **Warunek** | Jedno sprawdzenie w GEO5, np. przesuw. Wynik pokazuje wykorzystanie w procentach. |
| **Wariant** | Konkretna geometria i materiały ściany, np. wariant A ze stopą bazową oraz wariant B ze zmienioną stopą. |
| **Scenariusz** | Założenia, dla których liczymy wariant, np. nominalna woda lub woda o 1 m wyżej. |
| **Przebieg** | Wynik jednego przeliczenia danego wariantu w danym scenariuszu. Przebieg ma własny zestaw wyników i raport GEO5. |

Najpierw przygotowujemy model i raport referencyjny, potem analizę jednego wariantu, reguły i porównanie A/B. Równolegle sprawdzamy import PDF i przeliczamy scenariusze potrzebne do analizy wrażliwości. Przed oddaniem robimy próbę z nowym raportem.

Zakres opiera się na slajdach 8–21 wytycznych. Przypadek referencyjny opisuje przewodnik producenta. [Wytyczne projektu semestralnego](<../GTwB Projekt - omówienie i wytyczne.pdf>) · [Przewodnik Inżyniera GEO5 nr 2](https://data.fine.cz/handbooks-chapter-pdf/em2_pl.pdf)

Ten pakiet opisuje zakres realizacji i oczekiwane wyniki testów. Wyniki dodatkowych przebiegów i raport z wykonanych testów zespół uzupełni po przeliczeniu modeli.
