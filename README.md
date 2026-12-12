# computer-shop-2026mt

Sklep komputerowy – Lab 06–09 (Programowanie BackEnd). Autor: Mateusz Tupta.
Lab 06: dane i katalog, Lab 07: szczegóły, filtry, sloty, `/catalog`, Tailwind; Lab 08: PostgreSQL + Prisma; **Lab 09: logowanie GitHub (Better Auth), sesje w bazie, własny koszyk + rozszerzenia checkout i historia** ([sekcja Lab 09](#lab-09--uwierzytelnianie-i-własny-koszyk)).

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

---

# Lab 09 – Uwierzytelnianie i własny koszyk

Gałąź `lab09` odgałęziona od `lab08` (PR `lab08 → main` nie był jeszcze scalony, więc `main` nie zawierał Lab 08; PR `lab09 → main` zawiera też zmiany Lab 08).

## Wersje (Lab 09)
Bez zmian: Node 24.18.0, Next.js 16.3.8, Prisma 7.10.1, PostgreSQL 17. Nowe, przypięte dokładnie (`--save-exact`, lockfile w repo):
`better-auth` 1.7.7, `@better-auth/prisma-adapter` 1.7.14 (ciągnie własne `@better-auth/core` 1.7.30 – typy zgodne, build przechodzi), CLI `auth` 1.7.7 (devDependency, `npx --no-install auth`). Bez Auth.js.

## Konfiguracja
1. GitHub → Settings → Developer settings → **OAuth Apps** (nie GitHub App) → New OAuth App:
   Homepage URL `http://localhost:3000`, Authorization callback URL `http://localhost:3000/api/auth/callback/github`. Przy zmianie portu lub ścieżki auth trzeba zmienić oba adresy i `BETTER_AUTH_URL`.
2. `.env` (wzór w `.env.example`, bez `NEXT_PUBLIC_`): `BETTER_AUTH_SECRET` (`openssl rand -base64 32`, min. 32 znaki), `BETTER_AUTH_URL=http://localhost:3000`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `DATABASE_URL` (z Lab 08).
   Brak zmiennej zgłasza `requireEnv()` w `lib/auth-options.ts` (jawny błąd przy konfiguracji, bez rzutowania typu).
3. Zakres GitHub: jawnie `read:user` + `user:email` (`disableDefaultScope` + `scope`), bez uprawnień do repozytoriów. Błąd braku e-maila: OAuth App dostaje e-mail przez `user:email`; GitHub App wymagałaby osobnego uprawnienia „Email addresses: read”.
4. Ochrona `state` (PKCE + state w tabeli `Verification`), sprawdzanie `Origin` i bezpieczne cookies biblioteki – ustawienia domyślne; `disableCSRFCheck` / `disableOriginCheck` nie są ustawiane. Sprawdzone w produkcji: obcy `callbackURL` → `INVALID_CALLBACK_URL`, obcy `Origin` → `INVALID_ORIGIN`, URL autoryzacji zawiera `scope=read:user user:email` i poprawny `redirect_uri`.

```
docker compose up -d --wait
npm ci
npx --no-install prisma generate
npx --no-install prisma migrate deploy
npx --no-install prisma db seed
npm run lint
npm run test
npm run build
npm run start            # http://localhost:3000
```

## Integracja Better Auth
- `lib/auth-options.ts` – wspólne ustawienia (sekret, URL, GitHub, `session.cookieCache.enabled = false`), bez `server-only`.
- `lib/auth.ts` – instancja runtime: `betterAuth` + `prismaAdapter(getPrisma(), { provider: "postgresql" })` (istniejący klient z `lib/db.ts`, bez drugiego klienta Prisma), plugin `nextCookies()` (cookies w Server Actions).
- `auth.ts` (katalog główny) – tylko dla CLI: `dotenv/config` + `betterAuth(sharedAuthOptions())`, bez adaptera aplikacji i bez `server-only`.
- `app/api/auth/[...all]/route.ts` – `toNextJsHandler(auth)`.
- `lib/auth-client.ts` – `createAuthClient` z `better-auth/react`; `components/auth/SignInButton.tsx` (`signIn.social({ provider: "github" })`), `SignOutButton.tsx` (`signOut()` + `router.refresh()`, żeby nawigacja i chronione widoki od razu odpowiadały sesji serwera).
- Nawigacja (`components/auth/UserMenu.tsx`, komponent serwerowy) czyta sesję na serwerze i wysyła do klienta tylko nazwę użytkownika (bez tokenów, bez całych rekordów auth). Skutek: `headers()` w layoucie – wszystkie trasy są dynamiczne (`ƒ`); działanie katalogu, filtrów i szczegółów z Lab 07 bez zmian (testy Lab 06/07 i sprawdzenie w produkcji).
- Powrót po logowaniu: `lib/return-path.ts` – tylko znane ścieżki aplikacji (`/basket`, `/order-history[/id]`, `/product-list[/id]`, …), inaczej `/basket`; Better Auth i tak odrzuca zewnętrzny `callbackURL`.

## Modele i migracje
`npx --no-install auth generate --config ./auth.ts --adapter prisma --output auth.prisma` → porównanie z `schema.prisma` → scalenie → usunięcie `auth.prisma` (jest też w `.gitignore`).
- `User` z Lab 08 miał już pola Better Auth (stringowe `id`, `email` unikalny, `emailVerified`, `image`, daty) – dodane tylko relacje `sessions`, `accounts`. Jedna tabela użytkowników.
- Nowe: `Session` (`token` unikalny, `expiresAt`, FK `userId` CASCADE), `Account` (`accountId` = ID konta GitHub, `providerId`, tokeny OAuth – tylko w bazie), `Verification` (state OAuth).
- Różnica względem generatora: bez `@@map("user")` itd. – istniejąca tabela to `"User"`, mapowanie wymusiłoby przebudowę tabeli z danymi; nowe tabele nazwane spójnie (`"Session"`…). Adapter używa delegatów klienta (`prisma.user`, `prisma.session`…), które są identyczne. Daty jako `timestamptz(3)` jak w Lab 08.
- Migracje Lab 09: `…_auth_cart` (tabele auth; koszyk i jego ograniczenia – `Cart.userId` UNIQUE + FK CASCADE, `UNIQUE(cartId, productId)`, FK produktu RESTRICT, `CHECK (quantity BETWEEN 1 AND 99)` – istnieją już w zastosowanej migracji `cart` z Lab 08, więc nie są dublowane; zastosowanych migracji nie edytowałem), `…_checkout` (rozszerzenie: `Order.requestKey UUID` + `UNIQUE(userId, requestKey)`, sekwencja `order_number_seq` 100..999999).
  `migrate dev --create-only` wymaga potwierdzenia ostrzeżenia o nowym UNIQUE w trybie interaktywnym, więc SQL migracji `checkout` wygenerowałem przez `prisma migrate diff --from-config-datasource --to-schema …`, dopisałem sekwencję i zastosowałem `migrate dev`. Bez `auth migrate`, bez `migrate reset`.
- Seed: tylko `upsert` (niczego nie kasuje – test: użytkownik, sesja i koszyk z logowania przetrwają seed). Konta OAuth i sesje tworzy wyłącznie Better Auth.

## Kontrakt operacji koszyka
Właściciel jest ustalany **w jednym miejscu: `getCurrentUserId()` w `lib/session.ts`** (`auth.api.getSession({ headers: await headers() })` → `session.user.id`), wywoływane podczas obsługi żądania. Żadna operacja dostępna z przeglądarki nie przyjmuje ID właściciela.

| Operacja | Gdzie | Rezultat |
|---|---|---|
| `getMyCart()` | `app/basket/page.tsx` → `getCartForUser` (`lib/cart/repository.ts`) | koszyk `userId = session.user.id`; brak rekordu = pusty widok i suma 0 |
| `addProduct(productId)` | `addProductAction` (`app/basket/actions.ts`) → `addProductForUser` | +1 szt.; istniejąca pozycja zwiększa ilość, bez duplikatu |
| `setQuantity(itemId, quantity)` | `setQuantityAction` → `setQuantityForUser` | ilość 1..99 i ≤ stan, tylko we własnej pozycji |
| `removeItem(itemId)` | `removeItemAction` → `removeItemForUser` | usuwa tylko własną pozycję, odświeża podsumowanie |

- Mutacje w osobnym module `"use server"` (`app/basket/actions.ts`); z `FormData` czytane są tylko nazwane pola. Moduły danych mają `server-only`. Bez `transferCart`, bez listowania wszystkich koszyków.
- **Kontrola właściciela razem z operacją:** `UPDATE "CartItem" … FROM "Cart" c … WHERE ci.id = $item AND c."userId" = $user` oraz `DELETE … USING "Cart" … WHERE … c."userId" = $user` (jedno polecenie). Cudze i nieistniejące `itemId` → ta sama odpowiedź „Nie znaleziono tej pozycji w Twoim koszyku”.
- **Atomowe `addProduct`:** transakcja: `INSERT INTO "Cart" … ON CONFLICT ("userId") DO UPDATE … RETURNING id` (koszyk dopiero przy pierwszym zapisie, wyścig tworzenia rozwiązany przez bazę), potem `INSERT INTO "CartItem" … SELECT … WHERE amount >= 1 ON CONFLICT ("cartId","productId") DO UPDATE SET quantity = quantity + 1 WHERE quantity + 1 <= 99 AND quantity + 1 <= stan`. Równoległe żądanie czeka na blokadę wiersza i sprawdza warunek na aktualnej ilości. Odrzucenie wycofuje transakcję (nie zostaje pusty koszyk).
- Błędy oczekiwane to kontrolowany rezultat `{ ok: false, code, message, field }` (`unauthenticated`, `invalid`, `not_found`, `unavailable`, `limit`, `stock`, `empty`); awaria → `server_error` bez szczegółów (log tylko na serwerze). `redirect()` po checkoucie jest poza `try/catch`.
- CSRF dla własnych mutacji: Server Actions przyjmują tylko żądania z `Origin` zgodnym z `Host` (sprawdzone: obcy Origin → akcja nie wykonuje się), cookie sesji `SameSite=Lax`, `HttpOnly`.
- Odświeżanie: `revalidatePath('/basket')` po udanej mutacji; strony czytają sesję z `headers()`, więc nic prywatnego nie jest buforowane pod wspólnym kluczem.

## Polityka ilości i cen
- `productId`, `itemId`, ID zamówienia: `Number.isSafeInteger`, 1..2147483647 (zakres z Lab 06 / typ INTEGER) – `parseId` w `lib/cart/validation.ts`.
- Ilość: liczba całkowita 1..99 (`parseQuantity`), nie większa niż aktualny `Product.amount` (warunek w SQL operacji, nie CHECK czytający inną tabelę). 0 jest błędem zmiany ilości (usuwanie to osobna operacja). Produkt o stanie 0 nie jest dodawany.
- Baza egzekwuje niezależnie od walidatora: `CHECK (quantity BETWEEN 1 AND 99)`, `UNIQUE(cartId, productId)`, `UNIQUE(userId)`.
- Koszyk nie rezerwuje towaru i nie zmienia `Product.amount`. Po spadku stanu pozycja jest oznaczona („zostało tylko N szt.” / „niedostępny”) – można ją zmniejszyć lub usunąć; checkout jest wtedy zablokowany.
- Cena jednostkowa i suma liczone na serwerze z aktualnych danych produktu, w groszach (`BigInt` przy mnożeniu i sumowaniu, kontrola zakresu `Number.MAX_SAFE_INTEGER`); złote formatowane dopiero w UI (`formatPrice`). Cena, suma ani właściciel nie są przyjmowane z formularza.

## Rozszerzenia (Lab 09)
**Checkout transakcyjny** (`lib/orders/checkout.ts`, `checkoutAction`): formularz w koszyku niesie `requestKey` (UUID generowany na serwerze przy renderowaniu). Jedna transakcja: `SELECT … FROM "Cart" WHERE "userId" = $user FOR UPDATE` (właściciel z sesji, blokada koszyka) → jeśli zamówienie z tym `(userId, requestKey)` istnieje, zwraca je (ponowienie nie tworzy drugiego) → pozycje `FOR UPDATE` → dla każdej `UPDATE "Product" SET amount = amount - q WHERE id AND amount >= q RETURNING name, code, price` (warunkowe zmniejszenie stanu + aktualna cena/nazwa/kod jako snapshot; brak sztuk = wycofanie całości) → numer `ORD-000100…` z sekwencji → `Order` + `OrderItem` (snapshot, `lineTotal`/`total` jako `BigInt`) → usunięcie zamówionych pozycji koszyka → `redirect('/order-history/{id}')`. Dwa zakupy ostatniej sztuki: jeden sukces, drugi „Za mało sztuk…”. Status nowego zamówienia: `PENDING` (płatności poza zakresem).
**Historia użytkownika** (`/order-history`, `/order-history/[id]`, `lib/orders/repository.ts`): tylko zamówienia `userId = session.user.id`; szczegóły przez `findFirst({ where: { id, userId } })` – cudze i nieistniejące ID → ta sama strona 404. Wyświetlane są wyłącznie utrwalone wartości (nazwa, kod, cena, ilość, suma); usunięty produkt (`SetNull`) pokazuje się jako „produkt usunięty z katalogu”. Fixture: 6 zamówień dwóch fikcyjnych użytkowników (`user_demo_1`, `user_demo_2`) w seedzie. Powiązanie z kontem auth – lokalny skrypt (nie formularz):
`npx --no-install tsx scripts/link-demo-orders.ts user_demo_1 <e-mail konta GitHub A>` (wymaga, żeby użytkownik już się zalogował – sprawdza konto `github` w `Account`).

## Testy
`npm run test`: **9 plików, 175 testów – OK** (baza `shop_test`, odtwarzana z migracji).
- `tests/cart-validation.test.ts` – `parseId`, `parseQuantity` (0, ujemna, ułamek, 100, tekst, `1e2`…), klucz żądania, `safeReturnPath` (zewnętrzne URL, `//host`).
- `tests/integration/cart-repository.test.ts` – moduł danych z dwoma fikcyjnymi kontami: pusty koszyk bez tworzenia rekordu, ceny/suma z serwera (także > Int), korekta po spadku stanu, błędne dane bez zmian, A ↔ B (podmiana `itemId`), **równoległe `addProduct`: +2 przy dostępnym stanie, przy 1 sztuce dokładnie 1 sukces, 10 równoległych przy 95/99 → dokładnie 99**, CHECK 0/100 i UNIQUE z pominięciem walidatora (surowy SQL). Osobne produkty testowe (id 9101+).
- `tests/integration/protected-actions.test.ts` – Server Actions z **prawdziwą sesją**: sesje i podpisane cookie tworzy osobna, tylko testowa instancja Better Auth z pluginem `testUtils` (nie ma go w `lib/auth.ts`, więc nie ma publicznego obejścia logowania); weryfikuje je produkcyjne `auth`. Odmowa bez zmian danych: bez cookie, fałszywy cookie, token B z podrobionym podpisem, sesja usunięta z bazy, sesja wygasła, po `signOut`. Dodatkowe pola `userId`/`cartId` ignorowane; A nie zmienia/usuwa pozycji B; A nie czyta zamówienia B; awaria bazy → `server_error`; wylogowanie nie kasuje koszyka, ponowne logowanie go przywraca; checkout: snapshot, stan, czyszczenie koszyka, ponowienie (także równoległe) tego samego żądania → jedno zamówienie, ostatnia sztuka A vs B → jeden sukces.
- `tests/integration/db-outage.test.ts` – poprawna sesja + niedostępna baza: odczyt rzuca (→ `error.tsx`), akcja zwraca kontrolowany błąd.
- Kontrola testów: po usunięciu warunku `c."userId" = $user` z `setQuantity` testy A/B na obu poziomach kończą się błędem.

## Wyniki sprawdzeń w produkcji (`npm run build` + `npm run start`)
Bezpośrednie wywołania Server Actions (żądanie `multipart/form-data` z nagłówkiem `Next-Action`, poza formularzem) bez sesji / z fałszywym cookie / z dopisanym `userId=user_demo_1`: każda akcja (`addProduct`, `setQuantity`, `removeItem`, `checkout`) zwraca `unauthenticated`; w bazie pozycje `user_demo_1` bez zmian, brak nowych zamówień. Obcy `Origin` → akcja odrzucona przez Next.js. `/basket`, `/order-history`, `/order-history/1` bez sesji → widok z przyciskiem logowania. Katalog, filtry, szczegóły i `/catalog` działają jak w Lab 07.
Test A/B na dwóch rzeczywistych kontach GitHub (osobne profile przeglądarki): _do uzupełnienia po wykonaniu – opis scenariusza w sekcji „Demonstracja”._

## Demonstracja A/B (przeglądarka)
1. Profil 1 → zaloguj kontem A, dodaj produkty, zmień ilość; profil 2 → konto B, dodaj inny produkt. W `psql`: `SELECT c."userId", ci.* FROM "CartItem" ci JOIN "Cart" c ON c.id = ci."cartId";` – zanotuj `id` pozycji B.
2. Profil A, DevTools → Network: zmień ilość w koszyku, „Copy as fetch” żądania akcji, podmień `1_itemId` na ID pozycji B i wyślij w konsoli → „Nie znaleziono tej pozycji w Twoim koszyku”; w bazie pozycja B bez zmian. To samo dla usuwania, dopisanego `1_userId`, `/order-history/<id zamówienia B>` (404).
3. Wyloguj A i wyślij ponownie skopiowane żądanie → `unauthenticated`. Zaloguj A ponownie → koszyk wrócił.

## Odpowiedzi (Lab 09)
- **Co potwierdza OAuth, a co sklep:** GitHub potwierdza tylko, że osoba kontroluje konto GitHub (i podaje profil/e-mail). Sklep sam tworzy sesję i przy **każdej** operacji sprawdza, czy sesja jest ważna (w bazie) i czy dane należą do `session.user.id` – to autoryzacja, której GitHub nie wykonuje.
- **Identyfikatory:** ID konta GitHub (`Account.accountId`) to identyfikator u dostawcy; `User.id` to stringowe ID w naszej bazie (klucz obcy koszyka i zamówień – nie zmienia się przy zmianie e-maila); token sesji (`Session.token`, w podpisanym cookie `HttpOnly`) to sekret na czas sesji, który można unieważnić – nie jest tożsamością i nie trafia do klienta w JSON.
- **Dlaczego poprawny callback nie autoryzuje koszyka:** callback kończy logowanie (uwierzytelnienie). Każde późniejsze żądanie może przyjść bez sesji, z wygasłą/unieważnioną sesją albo z podmienionym `itemId` – dlatego każda operacja sprawdza sesję i właściciela w zapytaniu.
- **Limit ilości a dostępność:** limit i stan sprawdzane przy dodaniu to stan z chwili operacji; koszyk nie rezerwuje towaru, więc inni mogą kupić sztuki wcześniej – dostępność rozstrzyga dopiero warunkowe zmniejszenie stanu w transakcji checkoutu.
- **Unikalna para kluczy:** `UNIQUE(cartId, productId)` wymusza jedną pozycję na produkt (brak duplikatów także przy wyścigu), ale nic nie mówi o tym, *kto* może ją zmieniać – kontrolę właściciela robi warunek `c."userId" = session.user.id`.
- **Cena z przeglądarki:** klient może wysłać dowolne dane (DevTools, curl), więc cenę i sumę liczy serwer z bazy.
- **`use server` a autoryzacja:** dyrektywa tylko udostępnia funkcję jako endpoint POST (ID akcji jest w kodzie strony) – każdy może ją wywołać z dowolnymi argumentami; autoryzację musi wykonać sama funkcja.
- **Ukryty przycisk:** wystarczy skopiować żądanie akcji z DevTools albo wywołać je przez `fetch`/curl z nagłówkiem `Next-Action`.
- **Podmiana `itemId`:** `UPDATE/DELETE` z warunkiem właściciela nie dopasuje żadnego wiersza → `not_found` (ta sama odpowiedź co dla nieistniejącego ID), dane B bez zmian.

## Ograniczenia (Lab 09)
- Brak płatności; zamówienie z checkoutu ma status `PENDING` i nie da się go anulować z UI. Numery zamówień z sekwencji kończą się na `ORD-999999` (CHECK formatu).
- `addProduct` sprawdza stan bez blokady wiersza produktu (koszyk nie rezerwuje) – ostateczna kontrola jest w checkoucie.
- Wszystkie trasy są dynamiczne (sesja w nawigacji). `proxy.ts` nie jest używany – kontrola jest w funkcjach odczytu i mutacji.
- Przy niedostępnej bazie żądanie bez cookie (lub z niepoprawnie podpisanym) pokazuje widok logowania, bo Better Auth nie musi wtedy czytać bazy; z poprawną sesją – widok błędu.
- Adres wdrożenia (callback produkcyjny) – Lab 10.

## Źródła (Lab 09)
Better Auth 1.7.7: Installation, Prisma adapter, Next.js integration, GitHub provider, Security (CSRF/origin, cookies), CLI (`generate`), Database (core schema), Session management, plugin `testUtils` (kod w `node_modules/better-auth`); GitHub Docs: Creating an OAuth App, scopes for OAuth apps; Next.js 16: Authentication, `use server`, Server Actions security, `revalidatePath`, `redirect`; Prisma 7: relations, transactions, `migrate diff`; PostgreSQL 17: `INSERT … ON CONFLICT`, `SELECT … FOR UPDATE`, CHECK, sequences.
