# Wymagania na 5,0 i kryteria odbioru

Oceny są narastające. Cel **5,0** obejmuje działający interfejs, wszystkie 24 moduły, **ręczne podanie wyników M3A i automatyczny import M3B**, dziesięć gotowych reguł oraz co najmniej pięć własnych reguł z uzasadnieniem. Moduły poniżej odpowiadają slajdom 9–19. [Wytyczne projektu](<../GTwB Projekt - omówienie i wytyczne.pdf>)

| Ocena | Co dochodzi na tym poziomie |
|---|---|
| **3,0** | M1–M12, z ręcznym M3A, oraz M15. Działający interfejs i wykres słupkowy z progami. |
| **3,5** | M13–M14. Rozrzut i macierz stanu projektu. |
| **4,0** | M16–M18. Identyfikacja rezerw, ostrzeżenia i wszystkie reguły R1–R10. |
| **4,5** | M19–M20. Strategia następnego przebiegu i ocena skuteczności iteracji. |
| **5,0** | M3B, M21–M24 i co najmniej pięć własnych reguł w M18 z uzasadnieniem. |

## A. Dane projektu

| Moduł | Po czym poznamy, że jest gotowy |
|---|---|
| **M1 Metadane** | Można zapisać nazwę projektu, autorów, datę i nazwę wariantu. |
| **M2 Geometria** | Można zapisać wysokość ściany, szerokość podstawy, pięty i palca oraz grubość trzonu. Pola mają jednostki i są widoczne w porównaniu wariantów. |
| **M3A Wprowadzanie ręczne** | Formularz przyjmuje komplet pięciu wykorzystań i pozwala przejść pełną ścieżkę analizy. |
| **M3B Odczyt PDF** | Aplikacja uzupełnia pięć wyników z raportu GEO5 w obsługiwanym układzie. Dla wartości odczytanej z PDF-u pokazuje stronę i umożliwia weryfikację. |
| **M4 Walidacja** | Aplikacja wskazuje braki, błędne jednostki, wartości ujemne i pola o niejednoznacznym odczycie. Prawidłowa wartość powyżej 100% trafia do analizy jako przekroczenie. |

## B. Analiza wyników

| Moduł | Po czym poznamy, że jest gotowy |
|---|---|
| **M5 Ocena spełnienia** | Widać wynik każdego sprawdzenia i ocenę całego zestawu. Jedno przekroczenie 100% wystarcza do zgłoszenia niespełnionego warunku. Konflikt danych, np. wykryty rozjazd z opisem GEO5, wymaga weryfikacji. |
| **M6 Wykorzystanie** | Widać wykorzystanie obrotu, przesuwu, nośności podłoża, wymiarowania trzonu i stateczności ogólnej, każde w procentach. |
| **M7 Zapas** | Dla każdego warunku pokazujemy `100 − wykorzystanie` w p.p. Ujemna wartość pokazuje wielkość przekroczenia. |
| **M8 Ranking** | Pięć warunków jest uporządkowanych od największego do najmniejszego wykorzystania. Remisy pozostają widoczne. |
| **M9 Warunek ograniczający** | Aplikacja wyróżnia najwyższe wykorzystanie. Dla modelu referencyjnego to przesuw 93,5%. |
| **M10 Największa rezerwa** | Aplikacja wyróżnia najniższe wykorzystanie. Dla modelu referencyjnego to obrót 47,6%. |

## C. Ocena jakości i wizualizacja

| Moduł | Po czym poznamy, że jest gotowy |
|---|---|
| **M11 Cel** | Widoczny jest zakres docelowy 75–95% z wytycznych. |
| **M12 Odchylenia** | Tabela pokazuje różnicę względem granicy celu, gdy wynik jest poza zakresem. Przykład referencyjny to obrót 27,4 p.p. poniżej 75%. Przy dokładnie 95% pokazujemy „na górnej granicy”, 0 p.p. i ostrzeżenie R2. |
| **M13 Rozrzut** | Aplikacja liczy `największe u − najmniejsze u`. Wzorzec daje 45,9 p.p. i uruchamia R8. |
| **M14 Macierz stanu** | Tabela łączy pięć warunków, stopień wykorzystania, zapas, odchylenie od celu i status. Wyróżnia też warunki ograniczające. |
| **M15 Wykres słupkowy** | Pięć podpisanych słupków z wartościami, osią w procentach, liniami 60%, 75%, 95% i 100% oraz legendą. Skala obejmuje także wyniki powyżej 100%. |

## D. Reguły i ostrzeżenia

| Moduł | Po czym poznamy, że jest gotowy |
|---|---|
| **M16 Przewymiarowanie** | Aplikacja samodzielnie wskazuje warunki z dużą lub umiarkowaną rezerwą na podstawie R3 i R4. |
| **M17 Ostrzeżenia** | Widoczne są przekroczenie, bliskość granicy, duża rezerwa i duży rozrzut. Ostrzeżenie o niespełnieniu ma pierwszeństwo. |
| **M18 Baza reguł** | Działa dziesięć reguł prowadzącego i co najmniej pięć własnych. Każda własna dotyczy zmiany geometrii lub materiału i ma opis uruchomienia, uzasadnienie oraz źródło. |

## E. Następny przebieg i porównanie

| Moduł | Po czym poznamy, że jest gotowy |
|---|---|
| **M19 Strategia** | Karta łączy warunek ograniczający, największą rezerwę i uruchomione reguły. Podaje propozycję do GEO5, uzasadnienie oraz sprawdzenia potrzebne po zmianie. |
| **M20 Skuteczność iteracji** | Porównanie A/B pokazuje zmianę geometrii, różnice wszystkich pięciu wyników w p.p., zapas i rozrzut. Wniosek rozróżnia poprawę równowagi od pojawienia się przekroczenia. |

## F. Analiza wrażliwości

| Moduł | Po czym poznamy, że jest gotowy |
|---|---|
| **M21 Kąt tarcia φ** | Można jednocześnie wczytać i porównać przebiegi `φ − 2°`, nominalny i `φ + 2°`. |
| **M22 Poziom wody** | Można porównać przebiegi o poziomie wody obniżonym o 1 m, nominalnym i podniesionym o 1 m. |
| **M23 Obciążenie naziomu** | Można porównać przebiegi `q − 20%`, nominalny i `q + 20%`. |
| **M24 Ranking wpływu** | Widać ranking badanych parametrów, zakresy ich zmian i warunek, który najsilniej zareagował. Metoda rankingu jest opisana i sprawdzona na danych. |

Warstwa F przyjmuje **co najmniej trzy przebiegi jednocześnie**. Zaplanujemy siedem raportów, po dwa dla każdego z trzech parametrów oraz wspólny raport nominalny. Na przykładzie z M24 pojawia się też spójność podłoża `c`. Jeżeli prowadzący oczekuje tego parametru, uzgodnimy zakres zmian i dodamy dwa przebiegi do tego samego rankingu.

## Do oddania przed blokiem 5

- [ ] Kod źródłowy i instrukcja uruchomienia.
- [ ] Sprawozdanie z koncepcją, opisem modułów, regułami i ich źródłami, opisem użycia AI oraz wnioskami.
- [ ] Raport z wykonanych testów dla danych referencyjnych, z porównaniem wyników oczekiwanych i uzyskanych.
- [ ] Aplikacja przygotowana na wczytanie nowego raportu podczas testu na żywo.

[Reguły](03-reguly-eksperckie.md) · [Plan przebiegów i testów](06-przebiegi-testy-i-obrona.md)
