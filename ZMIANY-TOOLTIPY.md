# Zmiany: objaśnienia ⓘ (tooltipy) i nazwy kroków

Gałąź: `przeprojektowanie-ui`. Zmiany dotyczą tylko warstwy opisowej interfejsu. Nie zmieniają obliczeń, odczytu PDF ani ocen warunków.

## Po co

Program ma być zrozumiały dla osoby, która nie zna GEO5 ani wzorów. Przy pojęciach, skrótach i wynikach pojawiła się ikona ⓘ. Po najechaniu albo kliknięciu pokazuje, co dana rzecz oznacza, jakie ma skutki i co z nią zrobić.

## Co dodano

| Miejsce w aplikacji | Co ma objaśnienie ⓘ |
|---|---|
| **Wrażliwość** | Tytuł strony: za co odpowiada sekcja, jak liczona jest różnica w p.p. i ranking. Przykład w dymku bierze liczby z wczytanych raportów (bez raportów: przykład poglądowy 80% → 96%). |
| **Ocena warunków** | Kafelki „W zakresie docelowym", „Warunek ograniczający", „Największa rezerwa"; sekcje „Wykorzystanie na tle pasm oceny" i „Macierz stanu"; legenda ikon stanu warunku (spełniony, niespełniony, brak wyniku, sprzeczne dane). |
| **Ocena warunków → Reguły oceny** | Każda karta reguły R1–R10: co to znaczy, skutki, co zrobić. |
| **Iteracje i postęp** | „Najlepsza iteracja" (kryteria wyboru), „Odległość od celu" (z przykładem), sekcja „Odległość od celu", tytuł „Historia zmian" (co znaczy „bliżej" i „dalej od celu"). |
| **Plan optymalizacji** | „Metoda oceny zmian", „Macierz wpływu elementów na zapas warunków", „Zmiany odrzucone". |
| **Plan optymalizacji → Kolejne kroki w GEO5** | Przy tytule każdego kroku: czym jest element (palec, pięta, trzon, płyta, ząb, zbrojenie, głębokość posadowienia, drenaż) i jak zmiana wpłynie na każdy z pięciu warunków. |
| **Warunki i metodyka** | Reguły A1–A5 oraz R1–R10: ikona przy nazwie reguły, wyrównana w kolumnie. |

### Opisy dynamiczne

- **Wrażliwość:** przykład z największą zmianą z wczytanych raportów.
- **Kroki w GEO5:** aktualny wymiar elementu z raportu, kierunek zmiany dla każdego warunku („wzrośnie" lub „zmaleje", ewentualnie „mocno"), bieżące wykorzystanie w procentach oraz oznaczenie „zbliża do celu" lub „oddala od celu". Warunki, na które element nie wpływa, są pomijane.
- Opisy mechanizmów są ogólne i neutralne co do kierunku zmiany (np. „ramię sił rośnie wraz z długością palca"), więc pasują zarówno do „Skróć", jak i „Wydłuż".
- Dymek pokazuje kierunek zmiany, nie jej wielkość. O wyniku decyduje przeliczenie w GEO5.

## Zmiany nazw kroków optymalizacji

| Było | Jest |
|---|---|
| Pocienij trzon (k) | Zmniejsz grubość trzonu (k) |
| Pogrub trzon (k) | Zwiększ grubość trzonu (k) |
| Pocienij płytę fundamentową (xx) | Zmniejsz grubość płyty fundamentowej (xx) |
| Pogrub płytę fundamentową (xx) | Zwiększ grubość płyty fundamentowej (xx) |

## Zmienione i nowe pliki (`frontend/src`)

**Wspólne komponenty (opcjonalne propy, reszta aplikacji bez zmian):**
- `components/common/page.tsx` — `Section` dostał prop `info`.
- `components/common/status.tsx` — `Metric` dostał prop `info`.
- `components/common/visuals.tsx` — `InfoTip` przyjmuje opcjonalny `className` (szerokość dymka).

**Strony:**
- `features/sensitivity/SensitivityPage.tsx` — dymek przy tytule, dynamiczny przykład.
- `features/assessment/AssessmentPage.tsx` — dymki kafelków, sekcji, legendy i kart reguł.
- `features/iterations/IterationsPage.tsx` — dymki metryk, sekcji i historii zmian.
- `features/optimization/OptimizationPage.tsx` — dymki metody, macierzy i zmian odrzuconych.
- `features/optimization/components/MoveCard.tsx` — dymek elementu przy tytule kroku.
- `features/methodology/MethodologyPage.tsx` — ikony przy regułach R i A.

**Nowe pliki z treścią objaśnień:**
- `features/assessment/ruleInfo.tsx` — teksty reguł R1–R10 i A1–A5.
- `features/optimization/elementInfo.tsx` — teksty elementów ściany i generator dymka dynamicznego.

**Nazwy kroków:**
- `domain/optimization/strategy.ts` — cztery tytuły z tabeli powyżej.

## Jak sprawdzić

```powershell
cd frontend
npm ci
npm run lint
npm run build
npm run test:sensitivity -- ../przyklady/20.11-JK.pdf
npm run test:optimization -- ../przyklady/20.11-JK.pdf
npm run dev
```

W aplikacji wczytaj raporty (np. `20.11-JK.pdf`, `kontrolne/phi-minus.pdf`, `kontrolne/phi-plus.pdf`, `kontrolne/kontrola-q-minus.pdf`), a potem najedź na ikony ⓘ na stronach z tabeli. W „Wrażliwości" jako bazę wybierz `20.11-JK.pdf`.

Wyniki weryfikacji: lint bez błędów, build przechodzi, test:sensitivity 17/17, test:optimization 12/12.

## Czego ta zmiana nie obejmuje

- Brak ikon przy liście kroków po lewej, w „Założeniach projektu", przy krokach „Napraw" oraz na stronach „Dane z raportu", „Raporty", „Porównanie A/B" i „Ustawienia".
- Opisy mechanizmów fizycznych (np. dlaczego palec wpływa na obrót) pochodzą z macierzy wpływu w kodzie (`INFLUENCE` w `domain/assessment/analysis.ts`) i wiedzy inżynierskiej. Warto, aby osoba z doświadczeniem konstrukcyjnym je przejrzała.
- W rankingu Wrażliwości przy zerowych różnicach pokazuje się „Obrót (0 p.p.)" jako warunek z największą zmianą. To zachowanie istniejące wcześniej, nie zmieniane.
