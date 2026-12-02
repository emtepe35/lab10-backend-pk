// Rozszerzenie: EXPLAIN (ANALYZE, BUFFERS) zapytania katalogu na 200 000 produktów (baza testowa).
// Użycie: npx --no-install tsx scripts/explain.ts
import pg from "pg";
import { createTestClient, resetTestData, testDatabaseUrl } from "../tests/helpers/test-db.ts";

const url = testDatabaseUrl();
const prisma = createTestClient(url);
const client = new pg.Client({ connectionString: url });

const INDEXES = ['"Product_categoryId_idx"', '"Product_nameSortKey_id_idx"', '"Product_date_id_idx"'];
const FILTER = `"categoryId" = (SELECT id FROM "Category" WHERE code = 'gpu') AND amount > 0`;
const QUERIES: Record<string, string> = {
  "kategoria + dostępność + name (cała lista, jak w sklepie)": `SELECT * FROM "Product" WHERE ${FILTER} ORDER BY "nameSortKey" ASC, id ASC`,
  "kategoria + dostępność + name, LIMIT 20": `SELECT * FROM "Product" WHERE ${FILTER} ORDER BY "nameSortKey" ASC, id ASC LIMIT 20`,
  "kategoria + dostępność + newest, LIMIT 20": `SELECT * FROM "Product" WHERE ${FILTER} ORDER BY date DESC, id ASC LIMIT 20`,
  "bez filtra, name, LIMIT 20": `SELECT * FROM "Product" ORDER BY "nameSortKey" ASC, id ASC LIMIT 20`,
};

async function explain(label: string, sql: string) {
  const res = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`);
  const lines: string[] = res.rows.map((r) => r["QUERY PLAN"]);
  const scan = lines.find((l) => /on "Product"/.test(l))?.trim() ?? "";
  const time = lines.find((l) => l.startsWith("Execution Time")) ?? "";
  console.log(`  ${label}\n    ${scan}\n    ${time}`);
}

try {
  await resetTestData(prisma);
  const cat = await prisma.category.createManyAndReturn({
    data: ["cpu", "gpu", "ram", "disk"].map((code) => ({ code, name: code })),
  });
  void cat;
  await client.connect();
  await client.query(`
    INSERT INTO "Product"(id, code, name, "nameSortKey", description, image, price, amount, date, "categoryId")
    SELECT n, 'P' || lpad(n::text, 9, '0'), 'Produkt ' || md5(n::text), 'produkt ' || md5(n::text), 'opis', '/images/products/cpu.webp',
           (random() * 100000)::int, CASE WHEN n % 5 = 0 THEN 0 ELSE (random() * 100)::int + 1 END,
           now() - (random() * 700 || ' days')::interval,
           (SELECT id FROM "Category" ORDER BY id OFFSET (n % 4) LIMIT 1)
    FROM generate_series(1, 200000) n`);
  await client.query('ANALYZE "Product"');

  console.log("== Z INDEKSAMI ==");
  for (const [l, q] of Object.entries(QUERIES)) await explain(l, q);

  console.log("\n== BEZ INDEKSÓW (DROP INDEX w transakcji, na końcu ROLLBACK) ==");
  await client.query("BEGIN");
  for (const i of INDEXES) await client.query(`DROP INDEX ${i}`);
  for (const [l, q] of Object.entries(QUERIES)) await explain(l, q);
  await client.query("ROLLBACK");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
  await prisma.$disconnect();
}
