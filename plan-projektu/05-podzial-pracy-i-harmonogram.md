# Podział pracy i harmonogram

Projekt przewiduje **20 godzin lekcyjnych w pięciu blokach po cztery godziny**. W bloku 1 powstaje model referencyjny, w blokach 2–4 aplikacja, a blok 5 służy obronie i testowi na nowym raporcie. Oddajemy projekt przed blokiem 5. [Wytyczne, slajdy 20–21](<../GTwB Projekt - omówienie i wytyczne.pdf>)

## Podział na cztery osoby

| Osoba | Główne zadania | Co dostarcza i pokazuje |
|---|---|---|
| **1. Dane, import i VPS** | M1–M4. Wspólny model danych i API, ręczny formularz, parser, walidacja i uruchomienie na VPS-ie. | Import nowego raportu i odnośniki do źródeł. Instrukcja uruchomienia i przypadki testowe parsera. |
| **2. Analiza i interfejs** | M5–M15. Funkcje oceny, progi i ranking, a także React, macierz stanu i główny wykres. | Widok z wynikami referencyjnymi i testami obliczeń. Spójne ekrany i ich połączenie z API. |
| **3. Reguły i strategia** | M16–M19. R1–R10, pięć reguł zespołu, ich źródła i karta następnego przebiegu. | Wyjaśnienie reguły na obronie, zestaw testów i rozdział sprawozdania z uzasadnieniami. Koordynacja panelu AI po domknięciu zakresu ocenianego. |
| **4. Porównanie i wrażliwość** | M20–M24. Zestawienie A/B, jednoczesne wczytanie serii, mapa cieplna i ranking. | Przeliczone scenariusze, widok wrażliwości i zbiorczy raport testów. |

Każdy odpowiada też za przeliczenie części przypadków GEO5 oraz weryfikację modułu innej osoby. Osoba 4 dzieli siedem przebiegów wrażliwości między zespół i sprawdza ich porównywalność. Osoba 3 rozdziela przygotowanie materiału dowodowego dla pięciu własnych reguł.

## Bloki i wyniki

| Blok | Praca | Co ma działać na koniec |
|---|---|---|
| **1. Model i zakres** | Wykonać ścianę w GEO5, zapisać model nominalny i wygenerowany raport. Sprawdzić pięć wyników. Ustalić dane wspólne, podział pracy, zakres parametrów i interpretację progów. Przedstawić koncepcję prowadzącemu. | Możemy ręcznie potwierdzić oczekiwany zestaw wyników, a każdy wie, jakiej części danych używa jego moduł. |
| **2. Fundament aplikacji** | Zbudować formularz, API, analizę warunków, wykres i zapis wariantu. Równolegle rozpocząć parser na rzeczywistych raportach i zweryfikować format odczytu. Zacząć dodatkowe przebiegi GEO5. | M1–M15 działają na danych ręcznych. Parser odczytuje raport referencyjny w roboczej wersji, a zespół może wspólnie uruchomić projekt. |
| **3. Reguły i iteracje** | Dokończyć R1–R10, reguły własne, kartę M19 i porównanie A/B. Zintegrować import z formularzem. Zebrać przebiegi do wrażliwości i przygotować ich zestawienie. | Aplikacja przechodzi pełny cykl raport A → rekomendacja → raport B → wniosek. Zebrano rzeczywiste dane dla M21–M24. |
| **4. Domknięcie 5,0** | Ukończyć M3B i M21–M24, zweryfikować A1–A5, wdrożyć na VPS-ie i przeprowadzić test na nieznanym wcześniej raporcie. Dokończyć sprawozdanie i raport testów. Dodatkowy panel AI wdrożyć po weryfikacji zakresu ocenianego. | Wszystkie kryteria M1–M24 są sprawdzone. Aplikacja działa z VPS-a i lokalnie. Gotowe pliki do oddania i przygotowane dane do pokazu. |
| **5. Obrona** | Wczytać raport od prowadzącego, zinterpretować wyniki i pokazać porównanie oraz wrażliwość na przygotowanych danych. | Zespół potrafi wskazać źródło liczb i uzasadnić działanie reguł. |

## Praca z AI podczas tworzenia aplikacji

1. Dajemy AI pojedynczy moduł, jasne kryterium odbioru i próbkę danych. Możemy zacząć od polecenia „Zaimplementuj M7–M10. Dla wzorca zapas przesuwu wynosi 6,5 p.p., warunkiem ograniczającym jest przesuw, a największą rezerwę ma obrót”.
2. Weryfikujemy wyniki ręcznie lub przez testy i sprawdzamy zgodność z dokumentacją GEO5. Rekomendacje geotechniczne sprawdzamy źródłem i przebiegiem obliczeniowym.
3. Po zmianie moduł sprawdza druga osoba. W sprawozdaniu opisujemy, do czego użyliśmy AI i jak weryfikowaliśmy odpowiedzi. Ujmujemy zarówno pomoc przy kodowaniu, jak i objaśnienia generowane wewnątrz aplikacji.

## Materiały do oddania

- [ ] **Kod źródłowy** z instrukcją uruchomienia i informacją, jak wczytać dane referencyjne.
- [ ] **Sprawozdanie** zawierające koncepcję, opis modułów, reguły R1–R10 i przynajmniej pięć własnych z uzasadnieniem, źródła wiedzy geotechnicznej, opis wykorzystania AI i wnioski.
- [ ] **Raport z testowania** dla przypadku referencyjnego z wartościami oczekiwanymi i uzyskanymi oraz statusem sprawdzeń.
- [ ] **Zestaw danych do demonstracji** z raportem nominalnym, parą A/B i serią scenariuszy. Dane źródłowe pozwalają odtworzyć przykłady.

[Plan dla prowadzącego](01-plan-dla-prowadzacego.md) · [Próba generalna i testy](06-przebiegi-testy-i-obrona.md)
