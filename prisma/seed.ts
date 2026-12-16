import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";
import { validateProducts } from "../lib/products/validation.ts";
import { seedCatalog, seedDemo } from "./seed-data.ts";

// Seed jest właścicielem kategorii i produktów z data/products.json (klucze: code / id) oraz
// demo użytkownika/koszyka/zamówień: aktualizuje ich pola, niczego nie usuwa i nie rusza reszty.
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Brak DATABASE_URL");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

  try {
    // cały plik walidowany przed jakimkolwiek zapisem (transakcja tego nie zastępuje)
    const products = validateProducts(
      JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8")),
    );

    // jedna transakcja: błąd w dowolnym miejscu = brak częściowego importu
    await prisma.$transaction(
      async (tx) => {
        await seedCatalog(tx, products);
        // SEED_DEMO=0 (Production): tylko katalog, bez fikcyjnych użytkowników, koszyka i zamówień
        if (process.env.SEED_DEMO !== "0") await seedDemo(tx, products);
      },
      { timeout: 60_000 },
    );

    const [categories, count, orders] = await Promise.all([
      prisma.category.count(),
      prisma.product.count(),
      prisma.order.count(),
    ]);
    console.log(`Seed OK: kategorie=${categories}, produkty=${count}, zamowienia=${orders}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
