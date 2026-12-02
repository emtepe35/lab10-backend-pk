# computer-shop-2026mt

Sklep komputerowy – Lab 06–08 (Programowanie BackEnd). Autor: Mateusz Tupta.
Lab 06: dane i katalog, Lab 07: szczegóły, filtry, sloty, `/catalog`, Tailwind; **Lab 08: PostgreSQL + Prisma** (opis poniżej).

## Wersje
Node 24.18.0 (`.nvmrc`), npm 11.16.0, Next.js 16.3.8, React 19.2.8, TypeScript 5, ESLint 9, Vitest 4.1.12, Tailwind 4.3.5.
Prisma 7.10.1 (`prisma`, `@prisma/client`, `@prisma/adapter-pg` – ta sama wersja, zapisane dokładnie; `latest` na npm to 8.0.0-rc, więc nie używam `@latest`), `pg` 8.23.1, `tsx` 4.23.15, `dotenv` 18.0.10.
Baza: obraz `postgres:17` (`postgres@sha256:97fb5337…af1a9`), serwer PostgreSQL 17.12. Docker 29.8.2, Compose 5.5.1.

## Uruchomienie
```
copy .env.example .env          # ustaw wartości (hasło itd.)
docker compose up -d --wait     # baza + pg_isready
npm ci
npx --no-install prisma generate
npx --no-install prisma migrate deploy
npx --no-install prisma db seed
npm run lint
npm run test                    # testy integracyjne na osobnej bazie shop_test
npm run build
npm run start                   # http://localhost:3000
```
`.env.example`: `POSTGRES_DB/USER/PASSWORD/PORT` (czyta je `compose.yaml`), `DATABASE_URL` (aplikacja i CLI), `TEST_DATABASE_URL` (baza testowa, nazwa musi kończyć się na `_test`). Zmienne bez `NEXT_PUBLIC_`. Hasło w URL kodować (np. `@` → `%40`). Zmiana hasła w `.env` nie zmienia użytkownika w istniejącym wolumenie.
Wygenerowany klient (`lib/generated/`) jest poza repo – odtwarza go `prisma generate` (potrzebuje `DATABASE_URL`, ale nie łączy się z bazą).
Skróty: `npm run db:generate | db:deploy | db:seed`.
npm 11 przy `npm ci` pokazuje ostrzeżenie `allow-scripts` (zablokowane skrypty instalacyjne, m.in. prisma) – nie przeszkadza, bo `prisma generate` wykonuję jawnie.

### migrate dev vs migrate deploy
- `migrate dev` – lokalnie: porównuje schemat z bazą, tworzy nową migrację (`--create-only` pozwala dopisać własny SQL) i ją stosuje.
- `migrate deploy` – stosuje tylko zapisane migracje z `prisma/migrations` (bez tworzenia nowych); tak odtwarzam bazę na pustej (testy robią to automatycznie na `shop_test`).
Zastosowane migracji nie edytuję. `migrate reset` kasuje dane i nie służy do naprawiania konfliktów.

## Model i migracje
`prisma/schema.prisma`, migracje: `catalog` (Category, Product), `cart` (User, Cart, CartItem), `orders` (Order, OrderItem). Własny SQL jest w plikach `migration.sql`.
- **Category** (`code` unikalny: cpu/gpu/ram/disk, `name`) 1—N **Product**.
- **Product**: `id` jawny z JSON (bez autoincrement), `code` unikalny, `name`, `nameSortKey` (`@db.Text`, `COLLATE "C"` w migracji, liczony `nameSortKey()` z Lab 06), `description`, `image`, `price` (Int, grosze), `amount` (Int), `date` (`Timestamptz(3)`), FK `categoryId` z `ON DELETE RESTRICT`.
- **CHECK** (migracja `catalog`): `id >= 1`, `code ~ '^[A-Z0-9]{10}$'`, nazwa niepusta, `price >= 0`, `amount >= 0`, kategoria ∈ {cpu,gpu,ram,disk}. Zakres górny (2147483647) wynika z typu `INTEGER`.
- **Indeksy:** `(categoryId)` pod filtr kategorii (i FK), `(nameSortKey, id)` oraz `(date DESC, id)` pod oba sortowania z remisem po id; `code` ma tylko indeks z `@unique`. Przy 100 rekordach planner i tak może wybrać seq scan; wpływ na dużej tabeli w sekcji EXPLAIN.
- Mapowanie na widok: kategoria → `type` (`category.code`), cena w groszach, data `toISOString()` (milisekundy zachowane), `nameSortKey` nie wychodzi z repozytorium.

## Seed (`prisma/seed.ts`, `prisma/seed-data.ts`)
Waliduje cały `data/products.json` (walidator z Lab 06) **przed** zapisem, potem w jednej transakcji robi `upsert` 4 kategorii i 100 produktów (klucze: `code` / `id`; `nameSortKey` wspólną funkcją) oraz demo user/koszyk/4 zamówienia. Seed jest właścicielem tych wierszy: aktualizuje ich pola, niczego nie kasuje, innych danych nie rusza. Błąd = rollback i kod wyjścia ≠ 0, połączenie zamykane w `finally`.
Powtarzalność: dwa seedy dają ten sam stan – sprawdziłem hash `md5` wszystkich produktów (100 rekordów) przed i po (identyczny) oraz w teście integracyjnym. Zamówienia nie są nadpisywane (snapshot).
Migracja, `generate` i seed to trzy osobne kroki: migracja zmienia schemat bazy, `generate` tworzy klienta TypeScript ze schematu, seed wstawia dane (nic z tego nie uruchamia się automatycznie). Transakcja nie zastępuje walidacji, bo chroni spójność zapisu, ale nie wie, czy dane wejściowe mają sens (np. zły format daty też da się zapisać, jeśli kolumna go przyjmie).

## Repozytorium i renderowanie
- `lib/db.ts` – jeden klient Prisma (`PrismaPg`, `globalThis`, `server-only`, tworzony leniwie). `lib/products/prisma-repository.ts` – implementacja kontraktu z Lab 06 na Prisma (`where` + `orderBy`: `[{nameSortKey:"asc"},{id:"asc"}]` / `[{date:"desc"},{id:"asc"}]`, bez filtrowania w pamięci). Id spoza 1–2147483647 → `null` przed zapytaniem. Awaria bazy odrzuca Promise (bez `[]`/`null`, bez fallbacku do JSON).
- `lib/products/json-repository.ts` zostaje tylko jako adapter referencyjny w testach (porównanie kolejności); aplikacja go nie używa.
- **Polityka renderowania:** lista, szczegóły, `generateMetadata`, modal obrazu, panel polecanych i `/catalog` wywołują `await connection()` (z `next/server`, w stronach, nie w repozytorium) – dane z bazy czytane przy każdym żądaniu, bez buforowania. Usunąłem `generateStaticParams` z Lab 07 (build pokazuje te trasy jako `ƒ`).
- Zapis tylko lokalnie: `npx --no-install tsx scripts/set-amount.ts <id> <amount>` (waliduje id i stan, wymaga dokładnie 1 zmienionego rekordu). Brak publicznego API zapisu.

## Testy
`npm run test` (Vitest): unit (Lab 06/07) + integracyjne (`tests/integration`). Przed testami `global-setup` odmawia pracy, jeśli `TEST_DATABASE_URL` nie kończy się na `_test` lub wskazuje bazę aplikacji, po czym **usuwa i tworzy `shop_test` od zera i robi `migrate deploy`** (schemat wyłącznie z historii migracji). Czyszczenie tabel też sprawdza `current_database()`.
Wynik: 5 plików, 68 testów – OK. Pokrywają: CHECK/COLLATE w schemacie, dwukrotny seed, rollback przy błędzie, zgodność Prisma = adapter JSON (100 produktów × 30 kombinacji kryteriów, fixture nazw z Lab 06 z polskimi znakami, wielkością liter, remisami i NFC/NFD), milisekundy, stan zero, brak id/id spoza zakresu, awaria bazy (Promise odrzucony), zapis stanu, ograniczenia bazy przez surowy SQL (ujemna cena/stan, duplikat kodu i id, zły kod, pusta nazwa, brak kategorii, RESTRICT, koszyk 1..99 i unikalność, zamówienia, BigInt), snapshot zamówień, współbieżna rezerwacja.
Kolejność z fixture: `alfa`/`ALFA`/`Alfa` (1,2,5, remis po id) < `Beta` (3) < `Zeta` (4) < `Ą`/`A+U+0328` (7,8, ten sam klucz NFC) < `Łącznik` (6) – bajty UTF-8, identycznie w obu adapterach.

## Wyniki sprawdzeń (produkcja)
Skrypt w Edge (poza repo): cały zestaw scenariuszy z Lab 07 (filtry, Wstecz/Dalej, id błędne, modal, `[[...slug]]`) – OK na bazie.
**Trwałość:** stan produktu 1: 22 → 7 (skrypt) → widoczny w szczegółach i na liście „dostępne”; zmiana na 0 → szczegóły „Niedostępny (0 szt.)”, produkt na liście „niedostępne”; ustawiłem 7, zrestartowałem aplikację i kontener (`docker compose stop/start`), bez seeda stan nadal 7 na liście i szczegółach. Wartość ujemna i nieistniejące id są odrzucane (kod wyjścia 1). Potem przywróciłem dane seedem.
**Awaria bazy:** po `docker compose stop postgres` `/product-list` i `/product-list/1` pokazują „Coś poszło nie tak” (`error.tsx`, 200 przez streaming), nie pusty katalog ani „nie znaleziono”; `/product-list/abc` nadal „nie znaleziono produktu” (nie dotyka bazy); po `start` aplikacja działa bez restartu.

## Rozszerzenia (Lab 08)
- **Koszyk:** `User` (pola Better Auth, bez hasła), `Cart` (`userId` unikalny, kasowanie usuwa pozycje), `CartItem` (`cartId+productId` unikalne, CHECK 1..99 w osobnej migracji). Fikcyjny `user_demo_1` z koszykiem w seedzie.
- **Zamówienia:** `Order` (unikalny numer `ORD-000001…`, enum `PENDING/PAID/SHIPPED/CANCELLED`, `total` BigInt) i `OrderItem` (snapshot nazwy, kodu i ceny, `quantity > 0`, `unitPrice >= 0`, `lineTotal = unitPrice*quantity` jako BigInt z CHECK). Wybrałem relację opcjonalną `SetNull` + snapshot (usunięcie produktu nie usuwa historii). 4 deterministyczne zamówienia w seedzie; test pokazuje, że zmiana ceny produktu nie zmienia wartości zamówień, a usunięcie produktu zostawia pozycje.
- **Indeksy / EXPLAIN:** `npx --no-install tsx scripts/explain.ts` (200 000 produktów w `shop_test`, `EXPLAIN (ANALYZE, BUFFERS)`, porównanie z indeksami i bez – DROP INDEX w transakcji z ROLLBACK). Wynik: zapytanie jak w sklepie (cała lista kategorii) – bez różnicy (~34 ms vs ~35 ms; zwraca 1/4 tabeli i tak sortuje); `LIMIT 20` z sortowaniem po `nameSortKey`/`date` – index scan 0,17 ms vs seq scan + sort ~20 ms; bez filtra, `name`, `LIMIT 20`: 0,03 ms vs 19 ms. Koszt: 3 indeksy dodatkowe na zapisie i miejscu (sklep dziś nie ma paginacji, więc zysk dotyczy przyszłych zapytań z limitem; przy 100 rekordach różnicy nie ma).
- **Współbieżność:** `reserveStock` = jedno `UPDATE ... WHERE id AND amount >= n` (bez osobnego odczytu). `npx --no-install tsx scripts/reserve-demo.ts` – dwie konkurencyjne próby ostatniej sztuki: dokładnie jedna się udaje (`[true,false]`, stan 0); test: 20 prób przy stanie 5 = 5 sukcesów.

## Odpowiedzi
- **Kontener / wolumen / baza:** kontener to uruchomiony proces Postgresa (można go usunąć i odtworzyć), wolumen `pgdata` trzyma pliki danych poza kontenerem, baza (`shop`) to logiczny zbiór tabel w tych plikach. `docker compose down -v` kasuje wolumen, czyli dane. `localhost` na hoście to komputer użytkownika (stąd port opublikowany `127.0.0.1:5432`), w innym kontenerze to ten kontener, więc tam używa się nazwy usługi `postgres`. `pg_isready` potwierdza, że serwer przyjmuje połączenia, ale nie że migracje/dane/uprawnienia są gotowe.
- **Config CLI / generator / adapter:** `prisma.config.ts` mówi CLI skąd brać schemat, URL i seed; generator tworzy klienta TS w `lib/generated/prisma`; adapter `PrismaPg` łączy klienta z bazą w czasie działania aplikacji. Typy klienta nie sprawdzają danych od użytkownika (znikają po kompilacji, a baza i walidator operują na realnych wartościach). Moduł bazy jest `server-only` (import z komponentu klienta kończy się błędem builda).
- **Zachowane w kontrakcie repozytorium po zmianie adaptera:** sygnatury `getProducts`/`getProductById`, `[]` dla pustego wyniku, `null` dla nieznanego id, odrzucenie Promise przy awarii, kolejność i remisy, model domenowy (type, grosze, ISO). **Ograniczenia działające poza aplikacją:** CHECK, UNIQUE, FK, NOT NULL i RESTRICT w bazie (testy przez surowy SQL). **Zapis a bufor:** zapis do bazy nie unieważnia gotowego HTML/cache strony – dlatego strony czytają dane przy żądaniu (`connection()`) i nie ma buforowania.

## Ograniczenia
- Zapis stanu jest tylko lokalnym skryptem; brak autoryzacji, koszyka i checkoutu w aplikacji (Lab 09).
- Modele User/Cart/Order nie są jeszcze używane przez stronę; zamówienia testowane tylko na poziomie bazy.
- Katalog zwraca całą listę (bez paginacji); indeksy pomagają dopiero przy `LIMIT`.
- Testy zakładają działającą bazę (Docker) i `TEST_DATABASE_URL`; baza testowa jest przy każdym uruchomieniu usuwana i tworzona od nowa.
- Błąd bazy po stronie metadanych sprawdzałem tylko pośrednio (`/product-list/1` przy wyłączonej bazie pokazuje widok awarii).

## Źródła
Dokumentacja Prisma ORM v7 (config, `prisma-client`, adapter-pg, seeding, transactions), PostgreSQL 17 (CHECK, COLLATE, EXPLAIN), obraz `postgres` z Docker Hub, dokumentacja Next.js 16 (`connection`, route handlers, error). Obrazki: własne placeholdery (sharp).
