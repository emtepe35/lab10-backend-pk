import { afterAll, beforeEach, describe, expect, it } from "vitest";
import rawProducts from "@/data/products.json";
import { createProductRepository } from "@/lib/products/json-repository";
import { createPrismaProductRepository } from "@/lib/products/prisma-repository";
import { setAmount } from "@/lib/products/stock";
import type { Product, ProductCriteria } from "@/lib/products/types";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog, seedDemo } from "../../prisma/seed-data";
import { createTestClient, resetTestData } from "../helpers/test-db";
import { NAME_SORT_FIXTURE, UNICODE_EQUIVALENT_FIXTURE } from "../fixtures/name-sort";

const prisma = createTestClient();
const repo = createPrismaProductRepository(() => prisma);
const products = validateProducts(rawProducts);

const TYPES = ["cpu", "gpu", "ram", "disk"] as const;
const mk = (id: number, name: string, over: Partial<Product> = {}): Product => ({
  id,
  code: `FIX${String(id).padStart(7, "0")}`,
  name,
  type: TYPES[id % 4],
  price: 1000 + id,
  amount: id % 3 === 0 ? 0 : id,
  description: "opis",
  date: `2026-01-0${(id % 9) + 1}T00:00:00.000Z`,
  image: "/images/products/cpu.webp",
  ...over,
});

const seed = (items: Product[]) => prisma.$transaction((tx) => seedCatalog(tx, items));

beforeEach(async () => {
  await resetTestData(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("schemat z historii migracji", () => {
  it("ma ograniczenia CHECK i COLLATE C dla nameSortKey", async () => {
    const checks = await prisma.$queryRaw<{ conname: string }[]>`SELECT conname FROM pg_constraint WHERE contype = 'c'`;
    const names = checks.map((c) => c.conname);
    for (const n of [
      "product_price_nonnegative",
      "product_amount_nonnegative",
      "product_id_positive",
      "product_code_format",
      "cartitem_quantity_range",
      "orderitem_quantity_positive",
    ]) {
      expect(names).toContain(n);
    }
    const [{ collname }] = await prisma.$queryRaw<{ collname: string }[]>`
      SELECT c.collname FROM pg_attribute a JOIN pg_collation c ON c.oid = a.attcollation
      WHERE a.attrelid = '"Product"'::regclass AND a.attname = 'nameSortKey'`;
    expect(collname).toBe("C");
  });
});

describe("seed", () => {
  it("dwukrotny seed: 4 kategorie, 100 produktów, te same wartości, bez duplikatów", async () => {
    const run = () =>
      prisma.$transaction(async (tx) => {
        await seedCatalog(tx, products);
        await seedDemo(tx, products);
      });
    const snapshot = async () => ({
      categories: await prisma.category.count(),
      products: await prisma.product.findMany({ orderBy: { id: "asc" } }),
      orders: await prisma.order.count(),
      items: await prisma.orderItem.count(),
    });
    await run();
    const first = await snapshot();
    await run();
    const second = await snapshot();
    expect(first.categories).toBe(4);
    expect(first.products).toHaveLength(100);
    expect(second).toEqual(first);
    expect(first.orders).toBe(6);
    const p = first.products.find((x) => x.id === 5)!;
    expect(p.price).toBe(products.find((x) => x.id === 5)!.price);
  });

  it("seed nie kasuje użytkowników, sesji ani koszyków utworzonych podczas logowania", async () => {
    const run = () =>
      prisma.$transaction(async (tx) => {
        await seedCatalog(tx, products);
        await seedDemo(tx, products);
      });
    await run();
    const user = await prisma.user.create({ data: { id: "oauth_user", name: "Z logowania", email: "oauth@example.test" } });
    await prisma.session.create({ data: { id: "s1", token: "t1", expiresAt: new Date(Date.now() + 3_600_000), userId: user.id } });
    await prisma.cart.create({ data: { userId: user.id, items: { create: { productId: 1, quantity: 2 } } } });
    await run();
    expect(await prisma.user.count({ where: { id: "oauth_user" } })).toBe(1);
    expect(await prisma.session.count({ where: { userId: "oauth_user" } })).toBe(1);
    expect(await prisma.cartItem.count({ where: { cart: { userId: "oauth_user" } } })).toBe(1);
  });

  it("błąd w trakcie nie zostawia częściowo zaimportowanego katalogu", async () => {
    const broken = [...products.slice(0, 5), { ...products[5], code: products[0].code }]; // duplikat code
    await expect(seed(broken)).rejects.toThrow();
    expect(await prisma.product.count()).toBe(0);
    expect(await prisma.category.count()).toBe(0);
  });
});

describe("kolejność i filtry: Prisma = adapter JSON (Lab 06)", () => {
  const criteriaList: ProductCriteria[] = [];
  for (const type of [undefined, ...TYPES])
    for (const stock of [undefined, "available", "unavailable"] as const)
      for (const sort of ["name", "newest"] as const) criteriaList.push({ type, stock, sort });

  it("pełny zestaw 100 produktów, 30 kombinacji kryteriów", async () => {
    await seed(products);
    const json = createProductRepository(() => products);
    for (const c of criteriaList) {
      expect(await repo.getProducts(c), JSON.stringify(c)).toEqual(await json.getProducts(c));
    }
  });

  it("fixture nazw z Lab 06 (polskie znaki, wielkość liter, remisy, NFC/NFD)", async () => {
    const items = [...NAME_SORT_FIXTURE, ...UNICODE_EQUIVALENT_FIXTURE].map(([id, name]) => mk(id, name));
    await seed(items);
    const json = createProductRepository(() => items);
    const got = await repo.getProducts({ sort: "name" });
    expect(got).toEqual(await json.getProducts({ sort: "name" }));
    // klucze: alfa (1,2,5 – remis po id) < beta < zeta < ą (7,8 – NFC = NFD, remis po id) < łącznik (bajty UTF-8)
    expect(got.map((p) => p.id)).toEqual([1, 2, 5, 3, 4, 7, 8, 6]);
    expect(got.find((p) => p.id === 2)!.name).toBe("ALFA"); // oryginalna nazwa
  });

  it("remis przy newest rozstrzyga id rosnąco", async () => {
    const same = "2026-02-02T02:02:02.002Z";
    const items = [mk(3, "C", { date: same }), mk(1, "A", { date: same }), mk(2, "B", { date: same })];
    await seed(items);
    expect((await repo.getProducts({ sort: "newest" })).map((p) => p.id)).toEqual([1, 2, 3]);
  });
});

describe("odczyt", () => {
  it("data zachowuje milisekundy, cena w groszach, kategoria jako type", async () => {
    await seed([mk(1, "Produkt", { date: "2026-05-05T05:05:05.123Z", price: 123456, type: "gpu" })]);
    const p = (await repo.getProductById(1))!;
    expect(p.date).toBe("2026-05-05T05:05:05.123Z");
    expect(p.price).toBe(123456);
    expect(p.type).toBe("gpu");
    expect(p).not.toHaveProperty("nameSortKey");
  });

  it("stan zero istnieje, brak id i id spoza zakresu = null (bez błędu ORM), pusty wynik = []", async () => {
    await seed([mk(3, "Zero")]); // amount 0
    expect((await repo.getProductById(3))?.amount).toBe(0);
    expect(await repo.getProductById(999)).toBeNull();
    for (const id of [0, -1, 2147483648, 1.5, NaN]) expect(await repo.getProductById(id)).toBeNull();
    expect(await repo.getProducts({ type: "ram", stock: "available" })).toEqual([]);
  });

  it("niedostępna baza odrzuca Promise (nie [] i nie null)", async () => {
    const down = createTestClient("postgresql://x:y@127.0.0.1:1/down_test?connect_timeout=2");
    const bad = createPrismaProductRepository(() => down);
    await expect(bad.getProducts({})).rejects.toThrow();
    await expect(bad.getProductById(1)).rejects.toThrow();
    await down.$disconnect().catch(() => {});
  });
});

describe("trwały zapis stanu", () => {
  it("poprawna zmiana jest widoczna w repozytorium, ujemna odrzucona, dokładnie 1 rekord", async () => {
    await seed([mk(1, "A", { amount: 5 }), mk(2, "B", { amount: 7 })]);
    expect(await setAmount(prisma, "1", "0")).toEqual({ id: 1, before: 5, after: 0 });
    expect((await repo.getProductById(1))?.amount).toBe(0);
    expect((await repo.getProducts({ stock: "unavailable" })).map((p) => p.id)).toEqual([1]);
    expect((await repo.getProductById(2))?.amount).toBe(7); // inne rekordy bez zmian
    await expect(setAmount(prisma, "1", "-1")).rejects.toThrow();
    await expect(setAmount(prisma, "99", "1")).rejects.toThrow(/Brak produktu/);
    await expect(setAmount(prisma, "abc", "1")).rejects.toThrow();
    expect((await repo.getProductById(1))?.amount).toBe(0);
  });
});
