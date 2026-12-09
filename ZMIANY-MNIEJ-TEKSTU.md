# Zmiany: mniej tekstu w interfejsie

Gałąź: `przeprojektowanie-ui`. Cel: mniej tekstu na wierzchu i mniej powtórzonych ikon ⓘ. Zmiana dotyczy wyłącznie wyświetlania; dane, oceny i obliczenia są bez zmian.

## Co dodano

### Zwijane „Szczegóły" w kartach kroków (Plan optymalizacji → Kolejne kroki w GEO5)
- Na wierzchu karty zostały: tytuł, „Gdzie w GEO5", „Obecnie", opis akcji, siatka efektów na 5 warunków i ryzyka.
- Do zwijanego bloku „Szczegóły" trafiły: notatka o kierunku wg reguł inżynierskich i legenda strzałek, nowy blok „Dlaczego tak działa" (mechanizm wpływu elementu na warunki), ramka „Z Twoich iteracji" oraz „Po przeliczeniu sprawdź".
- Pierwszy krok jest domyślnie rozwinięty, pozostałe zwinięte.

## Co usunięto (powtórzone ikony ⓘ)

| Miejsce | Zmiana |
|---|---|
| Ocena warunków → „Macierz stanu" | Usunięto ikonę ⓘ. Opis obok mówił to samo. Do opisu dopisano, że ujemny zapas oznacza przekroczenie. |
| Iteracje → sekcja „Odległość od celu" | Usunięto ikonę ⓘ (trzykrotne powtórzenie z kafelkiem i opisem). Przykład obliczenia (25+0+0+0+3 = 28 p.p.) przeniesiono do ikony przy kafelku „Odległość od celu". |
| Plan → „Zmiany odrzucone" | Usunięto ikonę ⓘ. Do opisu dopisano, że ocena zmiany to korzyści − szkody − ryzyko. |
| Ocena warunków → kafelek „W zakresie docelowym" | Usunięto ikonę ⓘ. Zostaje hint „75% ≤ U < 95%" i pełne objaśnienie pasm przy sekcji „Wykorzystanie na tle pasm oceny". |
| Wykres iteracji → legenda zielonego pola | Usunięto ikonę ⓘ. Opis zakresu zostaje w samej legendzie. |

## Co zmieniono

- **Ikona ⓘ przy tytule kroku** pokazuje teraz tylko, czym jest element (np. palec, pięta) i jego wartość z bieżącego raportu. Kierunki zmian, procenty i „zbliża/oddala od celu" usunięto, bo dubluje je siatka efektów pod spodem.

## Zmienione pliki (`frontend/src`)

- `features/optimization/components/MoveCard.tsx` — zwijane „Szczegóły", użycie `ElementReasons`.
- `features/optimization/elementInfo.tsx` — `ElementInfo` skrócony; nowy `ElementReasons`.
- `features/optimization/OptimizationPage.tsx` — „Zmiany odrzucone" bez ⓘ.
- `features/assessment/AssessmentPage.tsx` — „Macierz stanu" i „W zakresie docelowym" bez ⓘ.
- `features/iterations/IterationsPage.tsx` — „Odległość od celu" bez ⓘ w sekcji.
- `components/charts/progressCharts.tsx` — legenda wykresu bez ⓘ.

## Jak sprawdzić

```powershell
cd frontend
npm run lint
npm run build
npm run dev
```

Wczytaj raport, wejdź w „Plan optymalizacji → Kolejne kroki w GEO5" i sprawdź zwijane „Szczegóły" (pierwszy krok rozwinięty, kolejne zwinięte).

## Czego ta zmiana nie obejmuje

- Opisy reguł R1–R10 i A1–A5 nadal są w ikonach ⓘ zarówno w kartach Oceny, jak i w tabelach Metodyki. Na stronie Metodyka lepszy byłby tekst widoczny w wierszu (zwijany).
- Nie skrócono wstępów sekcji ani kart reguł, nie dodano przełącznika „Skrócony / Pełny".
- Sprawdzono w przeglądarce tylko kartę kroku w Planie optymalizacji.
