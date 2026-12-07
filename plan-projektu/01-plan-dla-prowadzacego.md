# GEO5 Analyzer — propozycja projektu semestralnego

Projekt z geotechniki w budownictwie. Czteroosobowy zespół opracuje aplikację dla żelbetowej ściany kątowej obliczanej w GEO5.

## Cel projektu

Chcemy przygotować aplikację webową, która pomaga ocenić wyniki ściany kątowej i zaplanować następne przeliczenie. GEO5 wykonuje obliczenia konstrukcji. Nasza aplikacja przyjmuje raport GEO5, porządkuje wyniki, wskazuje ograniczenie i ocenia rezultat zmian na podstawie kolejnych raportów.

W modelu referencyjnym wszystkie pięć warunków jest spełnionych. **Przesuw ma 93,5% wykorzystania i tylko 6,5 punktu procentowego zapasu, a obrót ma 47,6% wykorzystania i 52,4 p.p. zapasu.** Przy zmianie geometrii trzeba więc sprawdzić jej wpływ na oba warunki. Aplikacja pokaże to zestawienie i po następnym przebiegu wskaże, czy zmiana przyniosła oczekiwany efekt.

## Przebieg pracy użytkownika

1. **Dodaje raport.** Podaje nazwę, autorów, datę, wariant i geometrię. Aplikacja odczytuje pięć wyników z PDF-u. Użytkownik może je zweryfikować oraz wprowadzić wyniki ręcznie.
2. **Ocenia wariant.** Widzi wykres wykorzystania z progami, tabelę zapasów, ranking i informacje o rozrzucie. Może przejść od liczby do jej miejsca w raporcie.
3. **Planuje zmianę.** Karta następnego przebiegu pokazuje warunek ograniczający, największą rezerwę, uruchomioną regułę, sugestię do przeliczenia i jej uzasadnienie.
4. **Porównuje efekt.** Po przeliczeniu zmodyfikowanego modelu w GEO5 aplikacja zestawia wyniki A i B. Zespół widzi, który warunek zyskał lub stracił zapas oraz czy wariant zachował komplet spełnionych sprawdzeń.
5. **Bada wrażliwość.** Zespół wczytuje jednocześnie serię raportów i porównuje wpływ kąta tarcia zasypki, poziomu wody i obciążenia naziomu na wszystkie pięć warunków.

## Zakres zaliczenia

Planujemy zrealizować **M1–M24**, w tym oba sposoby podawania wyników **M3A i M3B**, dziesięć reguł **R1–R10** oraz **pięć dodatkowych reguł z uzasadnieniem**. Analizę wrażliwości oprzemy na modelu nominalnym i sześciu dodatkowych przebiegach GEO5, zmieniając jeden parametr w każdej próbie. Rezultaty pokażemy w tabeli oraz na mapie cieplnej i uporządkujemy parametry według ich wpływu w sprawdzonych zakresach.

Interfejs powstanie w React, backend w Pythonie, a aplikację uruchomimy na VPS-ie. Dodatkowy panel AI wyjaśni zweryfikowane wyniki i aktywne reguły prostym językiem. Przykład objaśnienia będzie można powiązać z liczbami w raporcie i z uzasadnieniem reguły.

## Co pokażemy na obronie

Zaczniemy od importu nowego raportu, odczytania wyniku i wskazania następnego kroku. Następnie na przygotowanych i przeliczonych wcześniej wariantach pokażemy, jak aplikacja porównuje efekt zmiany geometrii oraz jak wskazuje najbardziej wpływowy parametr. Przed blokiem 5 oddamy kod z instrukcją uruchomienia, sprawozdanie i raport z testów modelu referencyjnego.

Na bloku 1 chcemy uzgodnić z prowadzącym formę aplikacji webowej oraz interpretację granic 75% i 95%. Proponujemy zaliczyć 75% do zakresu docelowego, a 95% do wyniku bliskiego granicy.

[Szczegółowa lista wymagań i kryteriów odbioru](02-wymagania-na-5.md) · [Wytyczne projektu](<../GTwB Projekt - omówienie i wytyczne.pdf>)
