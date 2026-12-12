import { afterAll, beforeAll, describe, expect, it } from "vitest";
import rawProducts from "@/data/products.json";
import { reserveStock } from "@/lib/products/stock";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog, seedDemo } from "../../prisma/seed-data";
import { createTestClient, resetTestData } from "../helpers/test-db";

const prisma = createTestClient();
const products = validateProducts(rawProducts);

beforeAll(async () => {
  await resetTestData(prisma);
  await prisma.$transaction(async (tx) => {
    await seedCatalog(tx, products);
    await seedDemo(tx, products);
  });
});
afterAll(async () => {
  await prisma.$disconnect();
});

// SQL poza ORM i walidatorem – ograniczenia musi egzekwować sama baza
const run = (sql: string) => prisma.$executeRawUnsafe(sql);
const cat = async (code: string) => (await prisma.category.findUniqueOrThrow({ where: { code } })).id;
const insertProduct = async (over: Record<string, string | number> = {}) => {
  const v = {
    id: 9001,
    code: "'ZZZZZZZZ01'",
    name: "'Test'",
    sort: "'test'",
    price: 1,
    amount: 1,
    cat: await cat("cpu"),
    ...over,
  };
  return run(`INSERT INTO "Product"(id, code, name, "nameSortKey", description, image, price, amount, date, "categoryId")
    VALUES (${v.id}, ${v.code}, ${v.name}, ${v.sort}, 'd', '/x.webp', ${v.price}, ${v.amount}, now(), ${v.cat})`);
};

describe("ograniczenia bazy przy pominięciu walidatora", () => {
  it("poprawny wiersz przechodzi (kontrola testu)", async () => {
    await insertProduct({ id: 9000, code: "'ZZZZZZZZ00'" });
    await run('DELETE FROM "Product" WHERE id = 9000');
  });

  it.each([
    ["ujemna cena", { price: -1 }],
    ["ujemny stan", { amount: -1 }],
    ["cena > Int", { price: 2147483648 }],
    ["id = 0", { id: 0 }],
    ["duplikat kodu", { code: `'${products[0].code}'` }],
    ["zły format kodu", { code: "'abc'" }],
    ["duplikat id", { id: 1 }],
    ["pusta nazwa", { name: "'   '" }],
    ["nieistniejąca kategoria", { cat: 999999 }],
  ])("odrzuca: %s", async (_n, over) => {
    await expect(insertProduct(over)).rejects.toThrow();
  });

  it("nie da się usunąć kategorii z produktami (RESTRICT)", async () => {
    await expect(run(`DELETE FROM "Category" WHERE code = 'cpu'`)).rejects.toThrow();
  });

  it("koszyk: ilość 1..99 i brak powtórzeń pozycji", async () => {
    const cart = await prisma.cart.findFirstOrThrow();
    const add = (productId: number, q: number) =>
      run(`INSERT INTO "CartItem"("cartId","productId",quantity) VALUES (${cart.id}, ${productId}, ${q})`);
    await expect(add(20, 0)).rejects.toThrow();
    await expect(add(20, 100)).rejects.toThrow();
    await expect(add(2, 1)).rejects.toThrow(); // para cartId/productId już istnieje
    await add(20, 99);
  });

  it("koszyk: unikalny userId i kasowanie koszyka usuwa pozycje", async () => {
    await expect(run(`INSERT INTO "Cart"("userId","updatedAt") VALUES ('user_demo_1', now())`)).rejects.toThrow();
    await run(`DELETE FROM "Cart"`);
    expect(await prisma.cartItem.count()).toBe(0);
  });

  it("zamówienie: dodatnia ilość, nieujemna cena, dokładny lineTotal, unikalny numer", async () => {
    const order = await prisma.order.findFirstOrThrow();
    const ins = (q: number, price: number, total: number) =>
      run(`INSERT INTO "OrderItem"("orderId","productName","productCode",quantity,"unitPrice","lineTotal")
           VALUES (${order.id}, 'x', 'y', ${q}, ${price}, ${total})`);
    await expect(ins(0, 10, 0)).rejects.toThrow();
    await expect(ins(1, -1, -1)).rejects.toThrow();
    await expect(ins(2, 10, 21)).rejects.toThrow(); // zła suma pozycji
    await expect(
      run(`INSERT INTO "Order"(number, "userId", total) VALUES ('ORD-000001', 'user_demo_1', 0)`),
    ).rejects.toThrow();
  });

  it("suma i cena pozycji mieszczą wynik mnożenia powyżej Int", async () => {
    const order = await prisma.order.findFirstOrThrow();
    const big = BigInt(2147483647) * 99n;
    await prisma.orderItem.create({
      data: { orderId: order.id, productName: "big", productCode: "BIG", quantity: 99, unitPrice: 2147483647, lineTotal: big },
    });
    const row = await prisma.orderItem.findFirstOrThrow({ where: { productCode: "BIG" } });
    expect(row.lineTotal).toBe(big);
    await prisma.orderItem.delete({ where: { id: row.id } });
  });
});

describe("historia zamówień (snapshot)", () => {
  it("zmiana ceny i nazwy produktu nie zmienia historii; usunięcie produktu zachowuje pozycje", async () => {
    const before = await prisma.order.findMany({ include: { items: true }, orderBy: { number: "asc" } });
    expect(before).toHaveLength(6); // fixture dwóch fikcyjnych użytkowników
    expect(new Set(before.map((o) => o.userId))).toEqual(new Set(["user_demo_1", "user_demo_2"]));
    for (const o of before) {
      expect(o.items.reduce((t, i) => t + i.lineTotal, 0n)).toBe(o.total); // suma = suma pozycji
    }
    await prisma.product.updateMany({ data: { price: { increment: 5000 } } });
    await prisma.product.update({ where: { id: 1 }, data: { name: "Zmieniona nazwa" } });
    const after = await prisma.order.findMany({ include: { items: true }, orderBy: { number: "asc" } });
    expect(after).toEqual(before);

    // produkt 3 jest w ORD-000002; koszyk już skasowany powyżej, więc nic go nie blokuje
    await prisma.product.delete({ where: { id: 3 } });
    const item = await prisma.orderItem.findFirstOrThrow({ where: { productCode: products[2].code } });
    expect(item.productId).toBeNull();
    expect(item.productName).toBe(products[2].name);
  });
});

describe("współbieżna rezerwacja", () => {
  it("dwie próby pobrania ostatniej sztuki: dokładnie jedna się udaje", async () => {
    await prisma.product.update({ where: { id: 30 }, data: { amount: 1 } });
    const a = createTestClient();
    const b = createTestClient();
    try {
      const results = await Promise.all([reserveStock(a, 30, 1), reserveStock(b, 30, 1)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect((await prisma.product.findUniqueOrThrow({ where: { id: 30 } })).amount).toBe(0);
    } finally {
      await a.$disconnect();
      await b.$disconnect();
    }
  });

  it("20 równoległych rezerwacji przy stanie 5: dokładnie 5 sukcesów, stan 0", async () => {
    await prisma.product.update({ where: { id: 31 }, data: { amount: 5 } });
    const results = await Promise.all(Array.from({ length: 20 }, () => reserveStock(prisma, 31, 1)));
    expect(results.filter(Boolean)).toHaveLength(5);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: 31 } })).amount).toBe(0);
  });
});
