# computer-shop-2026mt

Sklep komputerowy – Lab 06 + Lab 07 (Programowanie BackEnd). Autor: Mateusz Tupta.

## Wersje
Node 24.18.0 (`.nvmrc`), npm 11.16.0, Next.js 16.3.8, React 19.2.8, TypeScript 5, ESLint 9, Vitest 4.1.12, Tailwind CSS 4.3.5 (`@tailwindcss/postcss` 4.3.5, postcss 8.5.33). Lockfile w repo.

## Uruchomienie
```
npm ci
npm run lint
npm run test
npm run build
npm run start
```
Dane: `npm run generate` (seed 2026) tworzy `data/products.json`. Obrazki: `node scripts/generate-images.mjs`.

## Trasy
| URL | Opis |
|---|---|
| `/`, `/about`, `/basket`, `/order-history` | jak w Lab 06 |
| `/product-list` | katalog z filtrami i sortowaniem z URL |
| `/product-list/<id>` | szczegóły produktu |
| `/product-list/<id>/image` | obraz produktu (pełna strona; przy nawigacji z Link modal) |
| `/catalog`, `/catalog/<kategoria>`, `/catalog/<kategoria>/<id>` | rozszerzenie `[[...slug]]` |
| `/api/products?type=&sort=` | read-only API (Lab 06) |

### Kontrakt URL katalogu
`type` = all/cpu/gpu/ram/disk (domyślnie all), `stock` = all/available/unavailable (all), `sort` = name/newest (name).
Brak parametru → domyślna (bez komunikatu). Pusta, nieznana lub powtórzona wartość → domyślna + komunikat, reszta poprawnych zachowana. Nieznane nazwy parametrów są ignorowane. Do repozytorium trafiają tylko zwalidowane kryteria (`lib/products/route-params.ts`).

Przykłady:
- `/product-list?type=gpu&stock=available&sort=newest`
- `/product-list?type=gpu&type=cpu&sort=newest` → wszystkie kategorie, najnowsze, komunikat o błędnym `type`
- `/product-list?type=cpu&stock=unavailable` → pusty wynik (w danych brak niedostępnych cpu)
- `/product-list/6` → produkt ze stanem zero, `/product-list/abc`, `/12abc`, `/0`, `/-1`, `/01`, `/2147483648`, `/101` → widok braku produktu

Id: tylko `^[1-9]\d*$` + `Number.isSafeInteger` + max 2147483647 (`parseProductId`), dopiero potem odczyt z repozytorium.

### Sortowanie i remisy
`name`: klucz `normalize("NFC").toLowerCase().normalize("NFC")`, porównanie bajtów UTF-8 (`Buffer.compare`); `newest`: data malejąco. W obu wariantach remis → `id` rosnąco.

## Co jest zrobione (Lab 07)
- Szczegóły `[id]`: `generateMetadata` (tytuł z nazwy), `notFound()` dla złego formatu/nieistniejącego id (własny `[id]/not-found.tsx` z linkiem do katalogu). Awaria repozytorium nie jest łapana (`loadRouteProduct`, testy).
- Filtry: `next/form` (GET, nawigacja klientowa, wpis w historii → Wstecz/Dalej działają; `push`, bo to świadomie zatwierdzone ustawienia). Formularz ma `key` z wartości z URL, więc po Wstecz kontrolki zgadzają się z adresem. „Wyczyść” to zwykły link.
- Nawigacja: `NavLink` (mały komponent klienta, `usePathname`): `aria-current="page"` dla dokładnej ścieżki, `"true"` dla sekcji (`/product-list/5`), granica segmentu (`href + "/"`), `/` tylko dokładnie. Layout nie jest `use client`. Link do katalogu jest w layoucie sekcji, więc działa też po bezpośrednim wejściu na produkt.
- Testy: `tests/route.test.ts` (id, parametry, awaria vs notFound), plus testy z Lab 06. 40 testów.

### Rozszerzenia (wszystkie 5)
- **Parallel Routes:** slot `@featured` – 3 polecane (najnowsze dostępne, deterministycznie). `@folder` to slot (nie jest segmentem URL), URL zostaje `/product-list`. `default.tsx` dla hard load adresów, których slot nie dopasowuje, oraz `@featured/[id]/page.tsx` jako pusty stan na szczegółach. Dla `children` `default.tsx` nie jest potrzebny (każdy URL pod `/product-list` ma własny `page.tsx`).
- **Modal obrazu:** `@modal/(.)[id]/image` (przechwytuje `/product-list/<id>/image`; `(.)` liczy segmenty bez slotów) + `components/Modal.tsx` (`<dialog>`, Esc, klik w tło, przycisk, powrót fokusu na link, zamknięcie = `router.back()`). `@modal/page.tsx` i `@modal/[id]/page.tsx` to pusty stan po wyjściu (samo `default.tsx` nie wystarcza przy nawigacji klientowej). Bezpośrednie wejście/F5 na `/image` = pełna strona.
- **`[[...slug]]`:** `/catalog/[[...slug]]` obsługuje 0, 1 i 2 segmenty (`slug` to tablica segmentów, dla `/catalog` `undefined`; parametry zapytania `?x=` to osobny mechanizm). Waliduje liczbę segmentów, kategorię i zgodność produktu z kategorią (`/catalog/gpu/1` → 404). Przy `[...slug]` `/catalog` nie pasowałoby (potrzebny osobny `page.tsx`) – wnioskuję z dokumentacji, drugiego wariantu nie budowałem.
- **`generateStaticParams`:** prerenderowane id 1–10 (build pokazuje `●`), reszta na żądanie (`dynamicParams` domyślnie true – id 11–100 muszą działać, nieistniejące kończą się `notFound()`). Przed Lab 08 trzeba to dostosować do odczytu aktualnych danych.
- **Tailwind 4:** `postcss.config.mjs`, `@import "tailwindcss"` w `globals.css`; ostylowane katalog, szczegóły, modal, panel. Preflight zresetował nagłówki, więc `h1`/`p` mają bazowe style w `globals.css`.

## Wyniki sprawdzeń
Produkcja (`npm run build && npm run start`), skrypt w Edge (playwright, poza repo) + curl:
- Lint, 40 testów, build – OK.
- Szczegóły: id 1 i 6 (stan zero: „Niedostępny (0 szt.)”) działają, id 50 (poza prerenderowanymi) działa; `abc`, `12abc`, `0`, `-1`, `01`, `2147483648`, `99999999999999999999`, `101` → widok braku produktu z linkiem do katalogu.
- Filtry łącznie (gpu + available + newest): same dostępne gpu, kontrolki zgodne z URL; zmiana jednego filtra zachowuje pozostałe; Wstecz/Dalej przywracają filtry; powtórzony klucz → komunikat; pusty wynik → komunikat + „Wyczyść filtry”.
- Nawigacja: sekcja Produkty `aria-current="true"` na szczegółach, `page` na katalogu; licznik w headerze zachowany przy Link, zerowany po F5.
- Modal: otwarcie z klawiatury (Enter), fokus w modalu, Esc zamyka i URL wraca, fokus wraca na link, Wstecz zamyka, Dalej otwiera, przycisk „Zamknij”.
- 360 px: brak poziomego przewijania.

### Awaria szczegółów i metadanych (eksperyment, wymuszenie usunięte)
Tymczasowy `throw` dla id > 10, osobno w `generateMetadata` i w stronie:
- **Z `generateStaticParams`** (stan oddany): id poza prerenderowanymi → HTTP 500, odpowiedź to goły tekst „Internal Server Error” (bez layoutu i bez `error.tsx`), w logu serwera błąd z `digest`, użytkownik nie widzi treści błędu; w obu fazach tak samo. Nie jest to widok brak produktu ani `null`. Dodanie `global-error.tsx` nic nie zmieniło (sprawdzone dla błędu w `generateMetadata`).
- **Bez `generateStaticParams`** (sprawdzone osobno): strona jest strumieniowana, a błąd łapie `app/error.tsx` – „Coś poszło nie tak” w layoucie (HTTP 200, bo status poszedł przed błędem). Tak samo dla `generateMetadata` (pusty tytuł).
- Wniosek: ścieżka on-demand dla id spoza `generateStaticParams` ma gorszy widok awarii niż zwykła dynamiczna. To cena rozszerzenia; rdzeń wymagań (awaria ≠ brak produktu, brak szczegółów dla użytkownika) jest spełniony w obu wariantach. Awarię repozytorium sprawdzają też testy jednostkowe.

### Link vs bezpośrednie wejście, 404 a streaming
Wejście bezpośrednie pobiera pełny dokument HTML; kliknięcie `Link` pobiera tylko RSC (żądania z `?_rsc=`) i nie remontuje layoutu (stąd licznik). `/product-list/abc` zwraca HTTP **200** z widokiem „Nie znaleziono produktu” (+ `noindex`), bo `loading.tsx` powoduje streaming i status jest wysłany zanim strona wywoła `notFound()`. Dla porównania `/catalog/gpu/1` (bez `loading.tsx`) zwraca prawdziwe **404**. Widok „nie znaleziono” ≠ kod HTTP.

## Odpowiedzi
- **Format id vs brak vs awaria:** zły format – walidacja przed repozytorium (`notFound`); brak – repozytorium zwróciło `null` (`notFound`); awaria – wyjątek, który nie jest zamieniany na nic innego (error boundary / 500).
- **`[id]` a renderowanie:** folder `[id]` sam nie wymusza renderowania na żądanie; z `generateStaticParams` część stron jest prerenderowana, resztę (`dynamicParams`) Next renderuje przy pierwszym żądaniu. Odczyt danych i walidacja są na serwerze.
- **Walidacja URL mimo kontrolek:** adres można wpisać/zmodyfikować ręcznie. Dwa razy ten sam klucz daje tablicę – traktuję jako błąd i wracam do domyślnej. Stan w `useState` nie odtworzy widoku z linku, bo nie jest w adresie.
- **Link vs przeładowanie:** Link zachowuje layouty i ich stan klienta; pełne przeładowanie zeruje stan. Komponent `use client` też jest renderowany do HTML na serwerze (potem hydratacja). Wyróżnienie sekcji używa tylko `usePathname`, nie pobiera katalogu.

## Ograniczenia
- JSON tylko do odczytu; dane walidowane przy pierwszym odczycie, cache w procesie.
- Przy `generateStaticParams` błąd on-demand daje goły 500 (patrz wyżej). Nieistniejące id zwracają HTTP 200 (streaming).
- Modal i fokus sprawdzone tylko w Edge (headless), nie w innych przeglądarkach i bez czytnika ekranu. Kontrast i dostępność sprawdzone ręcznie, bez audytu.
- Brak testów komponentów; przeglądarkowy skrypt e2e nie jest w repo.
- Filtr „Zastosuj” wymaga kliknięcia (jawne zatwierdzenie), nie ma automatycznej aktualizacji.

## Źródła
Dokumentacja Next.js 16 (`node_modules/next/dist/docs`): dynamic segments, parallel/intercepting routes, `next/form`, `generateStaticParams`, error/not-found. Tailwind CSS z Next.js. Obrazki produktów – własne placeholdery generowane skryptem (sharp).
