# Przebiegi GEO5, testy i obrona

## 1. Jakie raporty przygotować

### Wariant nominalny i porównanie A/B

Zapisujemy model **A** z bloku 1 oraz jego PDF. Tworzymy kopię **B**, zmieniamy jeden wybrany parametr geometrii i przeliczamy. W obu przebiegach utrzymujemy to samo obciążenie, grunt, wodę i metodę sprawdzeń. W porównaniu pokazujemy też, co dokładnie zmieniono.

W raporcie z porównania zapisujemy pięć różnic `u_B − u_A`, zmianę rozrzutu, najmniejszy zapas i ocenę spełnienia. Mniejszy rozrzut jest poprawą równowagi. Przekroczenie warunku w B ma pierwszeństwo przy ocenie nowego wariantu.

### Analiza wrażliwości

Punktem wyjścia jest **ta sama geometria A** z ustawieniami nominalnymi. Tworzymy sześć dodatkowych kopii i w każdej zmieniamy tylko wskazany parametr. Wszystkie procenty pobieramy z obliczeń GEO5.

| Raport | Zmiana względem A nominalnego | Moduł |
|---|---|---|
| A nominalny | φ, poziom wody i naziom przyjmujemy jak w modelu bazowym. | M21–M24 |
| A φ− | Zmniejszamy kąt tarcia zasypki o 2°. | M21 |
| A φ+ | Zwiększamy kąt tarcia zasypki o 2°. | M21 |
| A woda− | Obniżamy poziom wody o 1 m. | M22 |
| A woda+ | Podnosimy poziom wody o 1 m. | M22 |
| A q− | Zmniejszamy obciążenie naziomu o 20%. | M23 |
| A q+ | Zwiększamy obciążenie naziomu o 20%. | M23 |

Przy wodzie zapisujemy **poziom względem tego samego odniesienia**. Jeśli formularz GEO5 przyjmuje głębokość mierzoną w dół, sprawdzamy kierunek zmiany przed zapisaniem scenariusza. Próba ±20% wymaga nominalnego obciążenia różnego od zera. Wspólny ekran pozwala wczytać **co najmniej trzy raporty w jednej operacji**. Docelowo wybieramy całą przygotowaną serię i przypisujemy pliki do scenariuszy. [Wytyczne, slajd 18](<../GTwB Projekt - omówienie i wytyczne.pdf>)

### Jak liczymy ranking M24

Dla każdego z pięciu warunków liczymy różnicę `wykorzystanie w scenariuszu − wykorzystanie nominalne`. Dla parametru wybieramy największą bezwzględną różnicę spośród dwóch odchyleń i wszystkich warunków. Sortujemy parametry według tej wartości. Pokazujemy również konkretny przebieg, warunek i znak zmiany.

Na przykładowych liczbach przesuw 93,5% w przebiegu nominalnym i 98,0% przy podniesionej wodzie daje **+4,5 p.p.** W docelowym raporcie liczby pochodzą z eksportów GEO5. Ranking dotyczy wybranych zakresów zmian, np. ±1 m i ±20%, co podpisujemy obok wyniku.

### Reguły A1–A5

Dla każdej własnej reguły przygotowujemy parę przebiegów pokazującą przesłankę i efekt zmiany. Jeżeli model referencyjny nie wywołuje danej reguły, dobieramy osobny przypadek obliczeniowy do jej sprawdzenia. Zapisujemy także przypadek bez spełnionej przesłanki. Obliczenia mogą pokazać poprawę lub pogorszenie. Wynik zapisujemy zgodnie z tym, co zwróci GEO5.

## 2. Oczekiwane wyniki referencyjne

| Kolejność | Sprawdzenie | Wykorzystanie | Zapas do 100% |
|---|---|---:|---:|
| 1 | Przesuw | 93,5% | 6,5 p.p. |
| 2 | Nośność podłoża | 89,1% | 10,9 p.p. |
| 3 | Wymiarowanie trzonu | 86,4% | 13,6 p.p. |
| 4 | Stateczność ogólna | 70,6% | 29,4 p.p. |
| 5 | Obrót | 47,6% | 52,4 p.p. |

Oczekujemy wyniku **5 z 5 warunków spełnionych**, przesuwu jako warunku ograniczającego i obrotu jako największej rezerwy. Rozrzut wynosi **45,9 p.p.** Obrót leży **27,4 p.p.** poniżej celu, a stateczność ogólna **4,4 p.p.** poniżej celu. Działają m.in. R3, R4, R5, R6, R7, R8 i R10. R1, R2 i R9 pozostają nieaktywne. [Wytyczne, slajdy 7 i 11–13](<../GTwB Projekt - omówienie i wytyczne.pdf>) · [Przewodnik GEO5 nr 2](https://data.fine.cz/handbooks-chapter-pdf/em2_pl.pdf)

## 3. Lista testów

| Test | Jak go wykonać | Wynik oczekiwany |
|---|---|---|
| **T1. Wzorzec ręcznie** | Wprowadzić pięć wartości wzorcowych i geometrię przez formularz. | Wyniki dokładnie jak w tabeli. Widok pokazuje ranking, rozrzut, macierz stanu i wykres. |
| **T2. Wzorzec z PDF** | Wczytać właściwy raport GEO5 i zweryfikować źródła wartości. | Pięć liczb poprawnie przypisanych, ten sam wynik analizy co w T1. |
| **T3. Nowy PDF** | Wczytać raport GEO5, którego osoba prezentująca wcześniej nie widziała. | Dane obecne w obsługiwanym układzie są odczytane prawidłowo. Niepewne lub brakujące pozycje wymagają weryfikacji. Analiza działa po potwierdzeniu kompletu. |
| **T4. Dane problematyczne** | Sprawdzić brak jednego warunku, powtórzone wyniki, przecinek dziesiętny, wartość ujemną i PDF z innego modułu. | Wartości poprawne są normalizowane. Błędy i niejednoznaczności są opisane, a niekompletna ocena pozostaje w stanie do weryfikacji. |
| **T5. Progi i remisy** | Wprowadzić m.in. 60%, 75%, 90%, 95%, 100%, 100,1%, rozrzut równy 30 p.p. i remis na pierwszym miejscu. | Zgodność z tabelą R1–R10. R10 wymaga wartości ściśle powyżej 90% i ściśle poniżej 60%. R8 wymaga przekroczenia 30 p.p. Wykres obejmuje 100,1%. |
| **T6. Reguły własne** | Dla A1–A5 uruchomić przypadek spełniający przesłanki i przypadek z brakującą lub niespełnioną przesłanką. | Widać tylko uzasadnione propozycje, a przekroczenia mają pierwszeństwo. W raporcie jest przebieg GEO5 weryfikujący każdą zmianę. |
| **T7. Porównanie A/B** | Przetestować parę o poprawionym zapasie oraz parę z mniejszym rozrzutem i nowym przekroczeniem. | Widać geometrię, różnice wszystkich pięciu wyników i informację, który wariant spełnia sprawdzenia. |
| **T8. Seria wrażliwości** | Wczytać co najmniej trzy pliki naraz, następnie przeprowadzić ranking na pełnej serii. Porównać wynik z obliczeniami ręcznymi. | Różnice w p.p. i ranking są poprawne. Brakujący przebieg jest oznaczony. |
| **T9. Uruchomienie** | Wejść na VPS, zalogować się, dodać raport i wykonać analizę. Sprawdzić też lokalne uruchomienie według instrukcji. | Da się przejść całą ścieżkę z dokumentacji. W przypadku niedostępności AI aplikacja nadal pokazuje wyniki i reguły. |

W raporcie dla każdego testu zapiszemy identyfikator, użyty plik lub dane, wynik oczekiwany, wynik uzyskany, status oraz zrzut ekranu albo odnośnik do danych. Rzeczywiste rezultaty i dowody dopiszemy przed oddaniem.

## 4. Scenariusz obrony

1. **Osoba 1** wczytuje nowy raport od prowadzącego. Pokazuje automatyczny odczyt, podgląd źródła i w razie potrzeby uzupełnienie pól. Obie ścieżki importu są dostępne podczas testu.
2. **Osoba 2** pokazuje wykres, warunek ograniczający, największą rezerwę i rozrzut. Wyjaśnia zapas i wskazuje, jak odczytać próg 100%.
3. **Osoba 3** otwiera kartę następnego przebiegu, wskazuje aktywną regułę i uzasadnia proponowaną zmianę. Jeśli panel AI jest gotowy, pokazuje jedno objaśnienie z odnośnikiem do źródłowej liczby.
4. **Osoba 4** na przygotowanych raportach pokazuje porównanie przeliczonych wariantów A/B, jednoczesny import scenariuszy i ranking wrażliwości.

Na próbę generalną jedna osoba podaje pozostałym raport spoza zestawu użytego przy budowie parsera. Po próbie zapisujemy wynik i wprowadzamy poprawki przed oddaniem. Raporty do demonstracji i możliwość lokalnego uruchomienia przygotowujemy przed blokiem 5.

[Harmonogram i materiały do oddania](05-podzial-pracy-i-harmonogram.md) · [Kryteria odbioru M1–M24](02-wymagania-na-5.md)
