// Użycie: npx --no-install tsx scripts/set-amount.ts <id> <amount>
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";
import { setAmount } from "../lib/products/stock.ts";

const [id, amount] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!url || id === undefined || amount === undefined) {
  console.error("Użycie: tsx scripts/set-amount.ts <id> <amount> (wymaga DATABASE_URL)");
  process.exit(2);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  const r = await setAmount(prisma, id, amount);
  console.log(`Produkt ${r.id}: amount ${r.before} -> ${r.after}`);
} catch (e) {
  console.error("BŁĄD:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
