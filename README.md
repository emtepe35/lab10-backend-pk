# computer-shop-2026mt

Sklep komputerowy – Lab 06 (Programowanie BackEnd). Autor: Mateusz Tupta.

## Wersje
Node 24.18.0 (`.nvmrc`), npm 11.16.0, Next.js 16.3.8, React 19.2.8, TypeScript 5, ESLint 9, Vitest 4.1.12. Lockfile w repo.

## Uruchomienie
```
npm ci
npm run lint
npm run test
npm run build
npm run start
```
Dane: `npm run generate` generuje `data/products.json` (seed 2026, ten sam seed = ten sam wynik). Obrazki: `node scripts/generate-images.mjs`.

## Co jest zrobione
- Trasy: `/`, `/product-list`, `/basket`, `/order-history`, `/about`, własny `not-found.tsx`, `error.tsx` (z `retry()`).
- Layout: root (header, footer, skip link) + layout `/product-list` (podnawigacja „Wszystkie produkty”, przyda się w Lab 07).
- Dane: `data/products.json` (100 produktów), walidacja `lib/products/validation.ts`, repozytorium `lib/products/json-repository.ts` (`server-only`).
- Testy: `tests/` (sortowanie name/newest, remisy, fixture nazw, filtry, `[]`, `null`, walidator, generator).
- Rozszerzenia: `GET /api/products?type=&sort=` (400 dla złych wartości), `loading.tsx` + `PRODUCTS_DELAY_MS`, licznik w headerze (`LayoutCounter`).
- Obrazki: własne placeholdery wygenerowane skryptem (sharp), brak zewnętrznych praw autorskich.

## Wyniki sprawdzeń (produkcja, `npm run start`)
- `/`, `/product-list`, `/basket`, `/order-history`, `/about` → 200, nieznany URL → 404 z linkiem powrotu.
- `/api/products?type=psu` i `?sort=x` → 400.
- Lint, 15 testów i build przechodzą.

## Eksperyment z awarią
Wymuszony `throw` w `ProductListPage`:
- Bez zmian `next build` **przerwał się** przy prerenderowaniu `/product-list` – strona jest statyczna, więc błąd wystąpił w buildzie, a nie przy żądaniu; to nie testuje error boundary.
- Z `export const dynamic = "force-dynamic"`: build OK, żądanie dało HTTP 500, w logu serwera `Error: EKSPERYMENT...` + `digest`, a do HTML nie trafiła treść błędu. Komunikat z `error.tsx` pokazuje się po stronie klienta (w przeglądarce tego nie oglądałem, sprawdzone tylko curlem).
- Wymuszenie usunięte.

## Odpowiedzi
- **page vs layout:** `page.tsx` to unikalna treść trasy, `layout.tsx` otacza strony segmentu i nie jest odtwarzany przy nawigacji. Osobny layout publicznej strony nie jest potrzebny – wystarcza root. Przy nawigacji przez `Link` wspólne zostają layouty (i ich stan).
- **Gdzie działa repozytorium:** na serwerze. Do przeglądarki trafia HTML (+ RSC payload) z danymi widocznymi na stronie, a nie cały JSON. Import JSON do komponentu klienckiego wrzuciłby wszystkie dane do bundla. `use client` nie wyklucza renderowania HTML na serwerze (SSR + hydratacja).
- **Brak funkcji ≠ awaria:** to zamierzony, znany stan (zwykła strona, 200), a awaria to nieoczekiwany wyjątek (500 → `error.tsx`). `error.tsx` nie łapie błędu layoutu z tego samego segmentu (tylko layout wyżej). Przy streamingu status HTTP jest wysłany zanim wiadomo, że zasób nie istnieje, więc „nie znaleziono” nie zawsze daje 404.
- **loading (dev vs prod):** `/product-list` jest statyczny, więc w produkcji opóźnienie jest tylko w buildzie i `loading.tsx` nie jest widoczny; w dev strona renderuje się na żądanie. Nie testowałem `next dev` (reasoning z dokumentacji).
- **Layout + Link:** licznik w headerze zachowuje wartość przy nawigacji `Link`, a po F5 zeruje się (layout nie jest remontowany vs pełne przeładowanie).

## Ograniczenia
- JSON tylko do odczytu, dane walidowane przy pierwszym odczycie i cache'owane w procesie.
- Brak sortowania/filtrów w UI, tylko nazwa rosnąco; brak testów komponentów i e2e.
- Wygląd minimalny, dostępność sprawdzona tylko ręcznie w kodzie (nagłówki, focus, skip link).

## Źródła
Dokumentacja Next.js 16 (`node_modules/next/dist/docs`), Node.js `Buffer.compare`.
