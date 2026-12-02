import "dotenv/config";
import { execFileSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../../lib/generated/prisma/client.ts";

const dbName = (url: string) => decodeURIComponent(new URL(url).pathname.slice(1));
const hostKey = (url: string) => {
  const u = new URL(url);
  return `${u.hostname}:${u.port || 5432}`;
};

/** URL odrębnej bazy testowej; odmawia, gdy nazwa nie kończy się na _test albo wskazuje bazę aplikacji. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Brak TEST_DATABASE_URL (zob. .env.example)");
  if (!/_test$/.test(dbName(url))) throw new Error("TEST_DATABASE_URL musi wskazywać bazę o nazwie kończącej się na _test");
  const app = process.env.DATABASE_URL;
  if (app && hostKey(app) === hostKey(url) && dbName(app) === dbName(url)) {
    throw new Error("TEST_DATABASE_URL wskazuje tę samą bazę co DATABASE_URL");
  }
  return url;
}

/** Usuwa i tworzy bazę testową od zera (schemat ma wynikać wyłącznie z historii migracji). */
export async function recreateTestDatabase(url = testDatabaseUrl()) {
  const name = dbName(url);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
}

/** prisma migrate deploy na bazie testowej (lokalne CLI, bez npx). */
export function migrateDeploy(url = testDatabaseUrl()) {
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

export function createTestClient(url = testDatabaseUrl()) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** Czyści dane – dopiero po sprawdzeniu, że klient jest połączony z bazą *_test. */
export async function resetTestData(prisma: PrismaClient) {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (!db.endsWith("_test")) throw new Error(`Odmowa czyszczenia bazy ${db}`);
  await prisma.$executeRawUnsafe(
    'TRUNCATE "OrderItem", "Order", "CartItem", "Cart", "User", "Product", "Category" RESTART IDENTITY CASCADE',
  );
}
