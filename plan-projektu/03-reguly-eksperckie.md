# Reguły eksperckie

**Warunek projektowy** to jedno sprawdzenie w GEO5, np. przesuw. **Reguła ekspercka** mówi aplikacji, jaki wniosek pokazać po odczytaniu wyniku. Może wskazać rezerwę, ostrzec o granicy albo podpowiedzieć zmianę do przeliczenia.

Każda reguła ma identyfikator, dane wejściowe, przesłankę, komunikat i priorytet. Reguła dodana przez zespół ma też propozycję zmiany, uzasadnienie, źródło i listę sprawdzeń po zmianie. GEO5 przelicza zmieniony model.

## Reguły prowadzącego R1–R10

`u` to wykorzystanie danego warunku w procentach. Dla czytelnego podziału proponujemy zakresy `[60, 75)`, `[75, 95)` i `[95, 100]`. Na slajdzie przedziały stykają się w 75% i 95%. Sposób obsługi tych wartości uzgodnimy na bloku 1 i wpiszemy do sprawozdania. [Wytyczne, slajdy 8 i 15](<../GTwB Projekt - omówienie i wytyczne.pdf>)

| ID | Jeżeli | Komunikat lub działanie |
|---|---|---|
| R1 | Istnieje wynik `u > 100%`. | Warunek niespełniony. Pokaż wszystkie przekroczenia i zalecenie korekty. |
| R2 | `95% ≤ u ≤ 100%`. | Warunek blisko granicy. Wstrzymaj sugestie zmniejszania geometrii. |
| R3 | `u < 60%`. | Duża rezerwa. Warto zbadać możliwość optymalizacji z uwzględnieniem pozostałych sprawdzeń. |
| R4 | `60% ≤ u < 75%`. | Umiarkowana rezerwa. Warto rozważyć optymalizację. |
| R5 | `75% ≤ u < 95%`. | Wynik w zakresie docelowym. |
| R6 | Wynik jest największy. | Oznacz warunek jako ograniczający. Przy remisie pokaż wszystkie. |
| R7 | Wynik jest najmniejszy. | Oznacz warunek z największym zapasem. Przy remisie pokaż wszystkie. |
| R8 | Największe wykorzystanie minus najmniejsze przekracza 30 p.p. | Projekt jest niezrównoważony. Wskaż rozrzut i wyniki skrajne. |
| R9 | Wszystkie pięć wyników jest w zakresie docelowym. | Projekt jest zrównoważony według kryterium zadania. Dalsza optymalizacja jest opcjonalna. |
| R10 | Jednocześnie dowolne `u > 90%` i dowolne `u < 60%`. | Wskaż warunek bliski granicy i warunek z rezerwą. Skup poszukiwania na zmianach, których wpływ na warunek ograniczający da się sprawdzić. |

## Pięć propozycji reguł zespołu

Progi i warunki uruchomienia są propozycjami dla tego projektu. Do finalnego sprawozdania zespół dopisze rzeczywiste warianty GEO5, wnioski i ewentualną korektę przesłanek. Każda reguła sugeruje zmianę geometrii lub materiału.

| ID | Kiedy uruchomić | Zmiana i uzasadnienie | Sprawdź po zmianie |
|---|---|---|---|
| **A1 · Odsadzka pionowa** | Przesuw ogranicza projekt, ma co najmniej 95%, stopa jest bez odsadzki i potwierdzono możliwość jej rozpatrzenia przy przyjętych warunkach gruntowych. | Przelicz wariant z odsadzką pionową. Odsadzka może zwiększyć obliczeniowy opór przeciw przesuwowi. [Przewodnik GEO5 nr 2](https://data.fine.cz/handbooks-chapter-pdf/em2_pl.pdf) | Przesuw, obrót, nośność podłoża oraz pozostałe sprawdzenia. |
| **A2 · Szersza stopa** | Nośność podłoża ogranicza projekt, ma co najmniej 95% i jest miejsce na poszerzenie fundamentu bezpośredniego. | Przelicz szerszą stopę. Może zwiększyć efektywną powierzchnię kontaktu z gruntem. Efekt zależy też od zmiany mimośrodu. [Analiza nośności fundamentu w GEO5](https://www.finesoftware.pl/pomoc/geo5/pl/analiza-nosnosci-fundamentu-01/) | Nośność podłoża, mimośród i pozostałe sprawdzenia. |
| **A3 · Grubszy trzon** | Trzon ma co najmniej 95%, a raport szczegółowy wskazuje zginanie jako sprawdzenie decydujące. | Przelicz grubszy trzon w sprawdzanym przekroju. Zwiększenie wysokości użytecznej przekroju może zwiększyć nośność na zginanie. [Weryfikacja przekroju żelbetowego w GEO5](https://www.finesoftware.eu/help/geo5/en/verification-of-rectangular-rc-cross-section-01/) | Zginanie, ścinanie, dobór zbrojenia i wszystkie pięć warunków. |
| **A4 · Lżejsza zasypka** | Stateczność ogólna ogranicza projekt, ma co najmniej 95% i jest alternatywny materiał o potwierdzonych parametrach. | Przelicz wariant z lżejszą zasypką. Mniejszy ciężar może ograniczyć siły napędzające poślizg, a zmiana dociążenia ściany wpływa też na inne sprawdzenia. [Podręcznik FHWA, rozdział o lekkich zasypkach](https://www.fhwa.dot.gov/engineering/geotech/pubs/nhi16027.pdf) | Stateczność ogólna, przesuw, obrót i pozostałe sprawdzenia. |
| **A5 · Cieńszy trzon** | Trzon ma mniej niż 60%, wszystkie warunki są poniżej 95% i możliwe jest zachowanie otuliny i rozmieszczenia zbrojenia. | Przelicz cieńszy trzon jako próbę zmniejszenia zużycia betonu. Duży zapas uzasadnia test, a zmniejszenie przekroju zmienia nośność i ciężar ściany. [Wymiarowanie ściany kątowej w GEO5](https://www.finesoftware.eu/help/geo5/en/dimensioning-01/) | Zginanie, ścinanie, zbrojenie i wszystkie pięć warunków. |

## Jak aplikacja wybiera komunikat

1. **Sprawdza komplet danych.** Przy brakach prosi o uzupełnienie. Dodatkowe przesłanki, np. możliwość poszerzenia stopy, są jawnie potwierdzane przez użytkownika, jeżeli raport ich nie zawiera.
2. **Najpierw pokazuje przekroczenia.** R1 ma pierwszeństwo. Własne reguły mogą wtedy podpowiedzieć korektę, jeśli spełniono ich przesłanki. R1 i R2 wstrzymują sugestie zmniejszania geometrii.
3. **Łączy rezerwę i ograniczenie.** Karta M19 podaje najwyższy i najniższy wynik, zastosowaną regułę oraz to, co zmienić i sprawdzić. Jeśli żadna szczegółowa reguła nie pasuje, użytkownik widzi ogólny kierunek oraz dane potrzebne do sprecyzowania zmiany.

### Jak udokumentować własną regułę

Dla A1–A5 zapisujemy nazwę przebiegu bazowego, warunki uruchomienia, źródło zasady, jedną zamierzoną zmianę w modelu i wyniki obu raportów. Wniosek odpowiada na pytania, **czy zmiana pomogła w założonym celu i jaki miała wpływ na resztę sprawdzeń**. Sprawdzamy też przypadek z niespełnioną przesłanką, np. brak potwierdzenia dostępnego miejsca dla A2.

[Wymagania M16–M20](02-wymagania-na-5.md#d-reguły-i-ostrzeżenia) · [Plan przebiegów i testów](06-przebiegi-testy-i-obrona.md)
