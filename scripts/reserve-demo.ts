// Rozszerzenie: współbieżna rezerwacja ostatniej sztuki (na bazie testowej, nie na danych sklepu).
// Użycie: npx --no-install tsx scripts/reserve-demo.ts
import { reserveStock } from "../lib/products/stock.ts";
import { createTestClient, resetTestData, testDatabaseUrl } from "../tests/helpers/test-db.ts";

const url = testDatabaseUrl();
const setup = createTestClient(url);
const a = createTestClient(url);
const b = createTestClient(url);
try {
  await resetTestData(setup);
  const cat = await setup.category.create({ data: { code: "cpu", name: "Procesory" } });
  await setup.product.create({
    data: { id: 1, code: "DEMO000001", name: "Ostatnia sztuka", nameSortKey: "ostatnia sztuka", description: "d", image: "/images/products/cpu.webp", price: 100, amount: 1, date: new Date(), categoryId: cat.id },
  });

  const results = await Promise.all([reserveStock(a, 1, 1), reserveStock(b, 1, 1)]);
  const left = (await setup.product.findUniqueOrThrow({ where: { id: 1 } })).amount;
  console.log("Wyniki prób:", results, "| stan po:", left);
  const wins = results.filter(Boolean).length;
  if (wins !== 1 || left !== 0) throw new Error("Oczekiwano dokładnie jednego sukcesu i stanu 0");
  console.log("OK: dokładnie jedna rezerwacja się udała");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await Promise.all([setup.$disconnect(), a.$disconnect(), b.$disconnect()]);
}
