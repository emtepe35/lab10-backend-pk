#!/usr/bin/env bash
# Rozszerzenie Lab 10: backup bazy Production (tylko odczyt) i restore do ODRĘBNEJ bazy testowej
# (lokalny kontener shop-restore, bez wystawionego portu), a potem porównanie obu baz.
# Uruchomienie (Git Bash, katalog projektu, Docker): bash scripts/backup-restore.sh
# Adres DIRECT bazy Production czytany z .env.operator (poza repo); hasło nie jest wypisywane.
set -euo pipefail

IMAGE=postgres:18            # wersja klienta >= wersji serwera Neon (18.x)
DUMP=backup.dump             # *.dump w .gitignore (zawiera dane użytkowników)
ROOTS="$(mktemp -d)"
trap 'rm -rf "$ROOTS"' EXIT

PROD_URL="$(node -e 'console.log(require("dotenv").parse(require("fs").readFileSync(".env.operator")).DATABASE_URL)')"
export PROD_URL
# obraz postgres nie ma pakietu CA: zaufane certyfikaty główne z Node (Mozilla) dla sslmode=verify-full
node -e 'require("fs").writeFileSync(process.argv[1] + "/roots.pem", require("tls").rootCertificates.join("\n"))' "$ROOTS"
HERE="$(pwd -W 2>/dev/null || pwd)"
ROOTS_HOST="$(cd "$ROOTS" && (pwd -W 2>/dev/null || pwd))"

echo "== backup $(date -u +%FT%TZ)"
MSYS_NO_PATHCONV=1 docker run --rm -e PROD_URL -e PGSSLROOTCERT=/certs/roots.pem \
  -v "$ROOTS_HOST:/certs:ro" -v "$HERE:/backup" "$IMAGE" \
  sh -c 'pg_dump "$PROD_URL" -Fc --no-owner --no-acl -f /backup/'"$DUMP"
ls -l "$DUMP"

echo "== restore do odrębnej bazy shop-restore"
docker rm -f shop-restore >/dev/null 2>&1 || true
MSYS_NO_PATHCONV=1 docker run -d --name shop-restore -e POSTGRES_PASSWORD=restore_only -e POSTGRES_DB=shop_restore \
  -v "$HERE/$DUMP:/tmp/backup.dump:ro" "$IMAGE" >/dev/null
until docker exec shop-restore pg_isready -U postgres -d shop_restore >/dev/null 2>&1; do sleep 1; done
sleep 2
MSYS_NO_PATHCONV=1 docker exec shop-restore pg_restore -U postgres -d shop_restore --no-owner --exit-on-error /tmp/backup.dump

SQL='select json_build_object(
 $$kategorie$$,(select count(*) from "Category"), $$produkty$$,(select count(*) from "Product"),
 $$uzytkownicy$$,(select count(*) from "User"), $$sesje$$,(select count(*) from "Session"),
 $$koszyki$$,(select count(*) from "Cart"), $$pozycje$$,(select count(*) from "CartItem"),
 $$zamowienia$$,(select count(*) from "Order"), $$migracje$$,(select count(*) from _prisma_migrations),
 $$suma_cen$$,(select sum(price) from "Product"), $$suma_ilosci_w_koszykach$$,(select coalesce(sum(quantity),0) from "CartItem"),
 $$pozycje_bez_koszyka_lub_produktu$$,(select count(*) from "CartItem" ci left join "Cart" c on c.id=ci."cartId" left join "Product" p on p.id=ci."productId" where c.id is null or p.id is null),
 $$koszyki_bez_uzytkownika$$,(select count(*) from "Cart" c left join "User" u on u.id=c."userId" where u.id is null),
 $$produkty_bez_kategorii$$,(select count(*) from "Product" p left join "Category" k on k.id=p."categoryId" where k.id is null),
 $$kolacja_nameSortKey$$,(select collation_name from information_schema.columns where table_name=$$Product$$ and column_name=$$nameSortKey$$),
 $$check$$,(select count(*) from pg_constraint where connamespace=$$public$$::regnamespace and contype=$$c$$),
 $$fk$$,(select count(*) from pg_constraint where connamespace=$$public$$::regnamespace and contype=$$f$$))::text'

echo "== porównanie"
PROD="$(SQL="$SQL" node -e '
const pg=require("pg");const c=new pg.Client({connectionString:process.env.PROD_URL});
c.connect().then(()=>c.query(process.env.SQL)).then(r=>{console.log(JSON.stringify(JSON.parse(r.rows[0].json_build_object)));return c.end()})')"
COPY="$(MSYS_NO_PATHCONV=1 docker exec shop-restore psql -U postgres -d shop_restore -tAc "$SQL" | node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(0,"utf8"))))')"
echo "Production: $PROD"
echo "Kopia:      $COPY"
if [ "$PROD" = "$COPY" ]; then echo "WYNIK: ZGODNE"; else echo "WYNIK: ROZBIEŻNOŚĆ"; exit 1; fi
