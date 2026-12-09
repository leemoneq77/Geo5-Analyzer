# Zmiany w interfejsie (gałąź `przeprojektowanie-ui`)

Jedno zbiorcze zestawienie zmian w warstwie opisowej i wykresach. Nie zmieniają obliczeń, odczytu PDF ani ocen warunków. Zastępuje trzy wcześniejsze pliki (`ZMIANY-TOOLTIPY.md`, `ZMIANY-WYKRES-ITERACJI.md`, `ZMIANY-MNIEJ-TEKSTU.md`).

Spis: 1. Objaśnienia ⓘ i nazwy kroków · 2. Wykres w „Iteracje i postęp" · 3. Mniej tekstu i mniej powtórzonych ikon · 4. Jak sprawdzić · 5. Czego zmiany nie obejmują

---

## 1. Objaśnienia ⓘ (tooltipy) i nazwy kroków

Program ma być zrozumiały dla osoby, która nie zna GEO5 ani wzorów. Przy pojęciach, skrótach i wynikach jest ikona ⓘ: po najechaniu albo kliknięciu pokazuje, co dana rzecz oznacza, jakie ma skutki i co z nią zrobić.

**Gdzie są objaśnienia (stan końcowy, po części 3):**

| Miejsce | Co ma objaśnienie ⓘ |
|---|---|
| **Wrażliwość** | Tytuł strony: za co odpowiada sekcja, jak liczona jest różnica w p.p. i ranking. Przykład bierze liczby z wczytanych raportów (bez raportów: poglądowy 80% → 96%). |
| **Ocena warunków** | Kafelki „Warunek ograniczający" i „Największa rezerwa"; sekcja „Wykorzystanie na tle pasm oceny"; legenda ikon stanu warunku (spełniony, niespełniony, brak wyniku, sprzeczne dane). |
| **Ocena warunków → Reguły oceny** | Każda karta reguły R1–R10: co to znaczy, skutki, co zrobić. |
| **Iteracje i postęp** | „Najlepsza iteracja" (kryteria wyboru), „Odległość od celu" (z przykładem), tytuł „Historia zmian". |
| **Plan optymalizacji** | „Metoda oceny zmian", „Macierz wpływu elementów na zapas warunków". |
| **Plan → Kolejne kroki w GEO5** | Przy tytule kroku: czym jest element (palec, pięta, trzon, płyta, ząb, zbrojenie, głębokość posadowienia, drenaż) i jego bieżąca wartość z raportu. |
| **Warunki i metodyka** | Reguły A1–A5 i R1–R10: ikona przy nazwie reguły, wyrównana w kolumnie. |

**Opisy dynamiczne:** przykład we „Wrażliwości" pochodzi z wczytanych raportów, a w krokach GEO5 ikona pokazuje aktualny wymiar elementu z raportu. Opisy mechanizmów są ogólne i neutralne co do kierunku zmiany, więc pasują zarówno do „Skróć", jak i „Wydłuż". Pokazują kierunek zmiany, nie jej wielkość; o wyniku decyduje przeliczenie w GEO5.

**Zmiany nazw kroków optymalizacji:**

| Było | Jest |
|---|---|
| Pocienij trzon (k) | Zmniejsz grubość trzonu (k) |
| Pogrub trzon (k) | Zwiększ grubość trzonu (k) |
| Pocienij płytę fundamentową (xx) | Zmniejsz grubość płyty fundamentowej (xx) |
| Pogrub płytę fundamentową (xx) | Zwiększ grubość płyty fundamentowej (xx) |

**Pliki:** wspólne komponenty `components/common/page.tsx` (`Section` ma prop `info`), `status.tsx` (`Metric` ma prop `info`), `visuals.tsx` (`InfoTip` ma opcjonalny `className`); strony `SensitivityPage`, `AssessmentPage`, `IterationsPage`, `OptimizationPage`, `MethodologyPage`; nowe pliki z treścią `features/assessment/ruleInfo.tsx` i `features/optimization/elementInfo.tsx`; nazwy kroków w `domain/optimization/strategy.ts`.

---

## 2. Wykres w „Iteracje i postęp"

**Problem:** gdy kilka warunków ma podobne wykorzystanie (np. przesuw 93,5%, nośność 89,1%, trzon 86,4%), linie, punkty i podpisy się nakładały, a wszystkie punkty były takimi samymi kółkami.

**Co zmieniono:**
- **Podpisy na końcu linii** (np. „Przesuw 93,5%") są rozsunięte w pionie o co najmniej 16 px, mają kolor swojej linii i pogrubienie.
- **Kształt punktu i styl linii** różnią się dla każdego warunku (kółko, kwadrat, trójkąt, romb, zaokrąglony kwadrat; linia ciągła, kreskowana, kropkowana).
- **Przełącznik „Jeden wykres" / „Osobne wykresy":** w drugim widoku pięć małych wykresów z tą samą skalą, pasem celu 75–95% i linią 100%. Tytuł pokazuje ostatnią wartość (np. „Przesuw 93,5%"), a pod wykresami jest lista iteracji z numerami użytymi na osi.
- **Pobierz PNG:** w widoku osobnych wykresów przycisk z listą pięciu warunków zapisuje wybrany wykres (np. `wykorzystanie-przesuw.png`, podwójna rozdzielczość, tło zgodne z motywem).
- **Legenda pod wykresem** (oba widoki): „Zielone pole — cel 75–95%" i „Czerwona linia — granica 100%". Z samego wykresu usunięto napis „cel 75–95%", bo cel jest w legendzie.

**Pliki:** `components/charts/progressCharts.tsx` (`IterationLines`, `downloadPng`), `components/charts/Chart.tsx` (opcjonalny `onReady` zwracający instancję wykresu).

---

## 3. Mniej tekstu i mniej powtórzonych ikon

**Dodano:** zwijane „Szczegóły" w kartach kroków (Plan → Kolejne kroki w GEO5). Na wierzchu zostają: tytuł, „Gdzie w GEO5", „Obecnie", opis akcji, siatka efektów na 5 warunków i ryzyka. W „Szczegółach": notatka o kierunku i legenda strzałek, blok „Dlaczego tak działa" (mechanizm wpływu elementu), ramka „Z Twoich iteracji" i „Po przeliczeniu sprawdź". Pierwszy krok jest domyślnie rozwinięty, pozostałe zwinięte.

**Usunięto (powtórzenia):**

| Miejsce | Zmiana |
|---|---|
| Ocena → „Macierz stanu" | Usunięto ⓘ; opis dopisuje, że ujemny zapas oznacza przekroczenie. |
| Iteracje → sekcja „Odległość od celu" | Usunięto ⓘ; przykład 25+0+0+0+3 = 28 p.p. przeniesiono do ⓘ przy kafelku. |
| Plan → „Zmiany odrzucone" | Usunięto ⓘ; opis mówi, że ocena zmiany (korzyści − szkody − ryzyko) nie jest dodatnia. |
| Ocena → kafelek „W zakresie docelowym" | Usunięto ⓘ; zostaje hint „75% ≤ U < 95%" i objaśnienie pasm przy sekcji „Wykorzystanie na tle pasm oceny". |
| Wykres iteracji → legenda zielonego pola | Usunięto ⓘ. |

**Zmieniono:** ikona ⓘ przy tytule kroku pokazuje teraz tylko, czym jest element i jego wartość z raportu. Kierunki zmian, procenty i „zbliża/oddala od celu" usunięto, bo dubluje je siatka efektów; mechanizm przeniesiono do „Szczegółów".

**Pliki:** `MoveCard.tsx`, `elementInfo.tsx` (`ElementInfo` skrócony, nowy `ElementReasons`), `OptimizationPage.tsx`, `AssessmentPage.tsx`, `IterationsPage.tsx`, `progressCharts.tsx`.

---

## 4. Jak sprawdzić

```powershell
cd frontend
npm ci
npm run lint
npm run build
npm run test:sensitivity -- ../przyklady/20.11-JK.pdf
npm run test:optimization -- ../przyklady/20.11-JK.pdf
npm run dev
```

W aplikacji wczytaj raporty (np. `20.11-JK.pdf`, `kontrolne/phi-minus.pdf`, `kontrolne/kontrola-q-plus.pdf`, `kontrolne/kontrola-q-minus.pdf`) i przejdź przez strony z tabel powyżej: ikony ⓘ, „Plan optymalizacji → Kolejne kroki w GEO5" (zwijane „Szczegóły") oraz „Iteracje i postęp → Wykres postępu" (przełącznik widoków, „Pobierz PNG", legenda).

Weryfikacja (część 1): lint bez błędów, build przechodzi, test:sensitivity 17/17, test:optimization 12/12.

---

## 5. Czego zmiany nie obejmują

- Brak ikon przy liście kroków po lewej, w „Założeniach projektu", przy krokach „Napraw" oraz na stronach „Dane z raportu", „Raporty", „Porównanie A/B" i „Ustawienia".
- Opisy reguł R1–R10 i A1–A5 są w ikonach ⓘ zarówno w kartach Oceny, jak i w tabelach Metodyki; na stronie Metodyka lepszy byłby tekst widoczny w wierszu.
- Opisy mechanizmów fizycznych pochodzą z macierzy wpływu (`INFLUENCE` w `domain/assessment/analysis.ts`) i wiedzy inżynierskiej; warto, aby osoba z doświadczeniem konstrukcyjnym je przejrzała.
- W rankingu Wrażliwości przy zerowych różnicach pokazuje się „Obrót (0 p.p.)" jako warunek z największą zmianą (zachowanie sprzed zmian, nie ruszane).
- Przy dwóch iteracjach linie wykresu są poziome; lepszy byłby widok „przed → po" (niezrobiony). Wykres nie był sprawdzany dla dużej liczby iteracji ani na telefonie, a PNG powstaje z SVG, więc czcionka może być systemowa.
- Nie skrócono wstępów sekcji ani kart reguł; nie dodano przełącznika „Skrócony / Pełny".
