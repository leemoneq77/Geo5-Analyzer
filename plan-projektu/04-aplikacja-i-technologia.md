# Aplikacja i technologia

Aplikacja webowa będzie dostępna pod wspólnym adresem. Jej główne widoki prowadzą od raportu do decyzji, co sprawdzić w następnym przebiegu.

## Ekrany

| Ekran | Co może zrobić użytkownik | Najważniejszy element |
|---|---|---|
| **Projekty i raporty** | Utworzyć projekt, dodać wariant i dane geometrii, wczytać PDF albo wpisać wyniki. | Podgląd pięciu odczytanych wartości z numerami stron i możliwością korekty. |
| **Przegląd wariantu** | Sprawdzić pięć warunków, zapasy, odchylenia, ranking i rozrzut. | Wykres słupkowy z progami 60%, 75%, 95%, 100% oraz macierz stanu. |
| **Następny przebieg i porównanie** | Zobaczyć proponowaną zmianę i porównać wynik przed i po przeliczeniu. | Karta z regułą i uzasadnieniem. W porównaniu jedna linia na warunek pokazuje oba wykorzystania i różnicę w p.p. |
| **Wrażliwość** | Wczytać serię raportów, przypisać je do scenariuszy i zobaczyć ranking parametrów. | Mapa cieplna zmian względem modelu nominalnego. Kliknięcie komórki otwiera wyniki konkretnego przebiegu. |

Po zamknięciu zakresu na 5,0 możemy dodać nakładkę przekrojów A/B, wykres tornado dla wybranego warunku i macierz łączonych scenariuszy wody i naziomu. W macierzy kombinacji wynik pojawia się po wczytaniu osobnego przebiegu GEO5 dla tej kombinacji.

## Co zapisujemy

- **Projekt:** nazwa, autorzy i data.
- **Wariant konstrukcji:** nazwa, geometria w metrach i materiały. Z wariantem można powiązać jego poprzednią wersję.
- **Scenariusz:** opis przypadku, φ zasypki, poziom wody i obciążenie naziomu z jednostkami. Zapisujemy zastosowane ustawienia obliczeń potrzebne do porównania wyników.
- **Przebieg:** wariant, scenariusz, pięć procentów wykorzystania, raport oraz sposób wprowadzenia danych. Dla odczytu PDF zapisujemy stronę, a tam, gdzie ustalimy położenie, również obszar źródłowy.
- **Rekomendacja:** identyfikator reguły, wyniki uruchamiające ją, propozycja zmiany, uzasadnienie i sprawdzenia po zmianie.

A i B mogą oznaczać dwie geometrie liczone przy tym samym scenariuszu nominalnym. A nominalny i A z wodą podniesioną o 1 m to dwa przebiegi tej samej geometrii. Dzięki temu wiadomo, co zmieniono w danej próbie.

## Import PDF i walidacja

1. Użytkownik dodaje PDF. Backend odczytuje sekcje i nazwy sprawdzeń, dopasowuje do nich liczby oraz zapisuje strony źródłowe. Obsługuje przecinki i kropki dziesiętne.
2. Interfejs pokazuje odczytane wartości obok podglądu. Jeżeli raport zawiera kilka faz, powtórzone wyniki lub braki, użytkownik widzi, które pola wymagają wyboru albo uzupełnienia.
3. Użytkownik potwierdza komplet. Backend waliduje go tak samo jak wyniki wprowadzone ręcznie. Obie ścieżki prowadzą do tej samej analizy i tych samych reguł.
4. Przed obroną sprawdzamy odczyt na więcej niż jednym rzeczywistym raporcie GEO5. Slajdy z wytycznymi służą do sprawdzenia liczb wzorcowych. Do budowy parsera wykorzystamy raporty wyeksportowane z GEO5. [Przykładowy raport producenta](https://www.finesoftware.eu/data/pages/programs/geo5/cantilever-wall/en/cantilever-wall-sample-report.pdf)

## Stack

| Warstwa | Wybrane rozwiązanie | Zadanie |
|---|---|---|
| Interfejs | **React, TypeScript, Vite, Tailwind CSS i shadcn/ui** | Formularze, zakładki, tabele, stany błędów i panel rekomendacji. [React i Vite](https://react.dev/learn/build-a-react-app-from-scratch) · [shadcn/ui](https://ui.shadcn.com/docs/installation/vite) |
| Wykresy i podgląd | **Plotly.js i PDF.js** | Wykresy, mapa cieplna i otwieranie strony źródłowej raportu. [Plotly.js](https://plotly.com/javascript/heatmaps/) · [PDF.js](https://mozilla.github.io/pdf.js/examples/index.html) |
| Backend | **Python, FastAPI, Pydantic i pdfplumber** | API, walidacja, odczyt PDF, obliczenia na wynikach i reguły eksperckie. [FastAPI](https://fastapi.tiangolo.com/) · [pdfplumber](https://github.com/jsvine/pdfplumber) |
| Dane | **PostgreSQL i prywatny wolumen na PDF-y** | Trwały zapis projektów, przebiegów, raportów i źródeł liczb. |
| VPS | **Docker Compose i Caddy** | Zbudowany interfejs i API pod jedną domeną z HTTPS. Baza jest dostępna w sieci kontenerów, a raporty po zalogowaniu przez API. [Docker Compose](https://docs.docker.com/compose/how-tos/production/) · [Caddy](https://caddyserver.com/docs/automatic-https) |
| Testy | **pytest i Playwright** | Testy formuł, parsera i reguł oraz pełnej ścieżki od wczytania raportu do analizy. |

Kod znajdzie się w jednym repozytorium z katalogami `frontend/` i `backend/` oraz konfiguracją Compose. Zespół sprawdzi uruchomienie lokalne i na VPS-ie przed obroną. Na VPS-ie przewidujemy konta dla zespołu oraz kopię bazy i plików z raportami.

## Dodatkowy panel AI

Przyciski **„Wyjaśnij wariant”** i **„Wyjaśnij różnice A/B”** przesyłają identyfikatory przebiegów do FastAPI. Backend przekazuje modelowi zatwierdzone wyniki, różnice, uruchomione reguły i źródła potrzebne do objaśnienia. Model odpowiada po polsku. Aplikacja podpina pod odpowiedź odnośniki i wyświetla wartości z własnych danych.

Klucz API jest zapisany po stronie backendu. Reguły, import i porównanie działają niezależnie od dostępności dostawcy AI. W pierwszej kolejności zespół domyka zakres oceniany. [OpenAI Responses API](https://developers.openai.com/api/docs/quickstart)

[Wymagania na 5,0](02-wymagania-na-5.md) · [Podział pracy](05-podzial-pracy-i-harmonogram.md)
