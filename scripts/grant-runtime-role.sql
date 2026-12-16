-- Rola runtime aplikacji (tylko DML) w zdalnej bazie Production.
-- Uruchom JEDEN RAZ jako właściciel schematu (Neon: neondb_owner) w SQL Editor dostawcy,
-- PO `prisma migrate deploy`. Hasło wpisz tylko w edytorze dostawcy – nie zapisuj go w repo.
-- Rola tworzona przez SQL (nie w konsoli Neon), więc nie dostaje neon_superuser.

CREATE ROLE app_runtime WITH LOGIN PASSWORD '<WPISZ_LOSOWE_HASLO>';

GRANT CONNECT ON DATABASE neondb TO app_runtime;
GRANT USAGE ON SCHEMA public TO app_runtime;

-- tabele i sekwencje już utworzone przez migracje
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_runtime;

-- obiekty tworzone przez kolejne migracje (wykonywane jako neondb_owner)
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_runtime;

-- historia migracji należy wyłącznie do procesu migracyjnego
REVOKE ALL ON TABLE "_prisma_migrations" FROM app_runtime;

-- kontrola: brak prawa DDL (oczekiwane: false, true)
SELECT has_schema_privilege('app_runtime', 'public', 'CREATE') AS can_ddl,
       has_table_privilege('app_runtime', '"CartItem"', 'INSERT') AS can_write_cart;
