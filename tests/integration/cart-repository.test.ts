import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addProductForUser, getCartForUser, removeItemForUser, setQuantityForUser } from "@/lib/cart/repository";
import { createTestClient, createTestProducts, createTestUser, resetTestData } from "../helpers/test-db";

// Moduł danych z jawnie podanym userId (dwa fikcyjne konta). To, skąd serwer bierze userId,
// sprawdza osobno protected-actions.test.ts (prawdziwa sesja Better Auth).
const prisma = createTestClient();
const A = "test_user_a";
const B = "test_user_b";
const P1 = 9101; // stan 10
const P2 = 9102; // stan 1
const P3 = 9103; // stan 0
const P4 = 9104; // stan 500 (limit 99)

beforeEach(async () => {
  await resetTestData(prisma);
  await createTestProducts(prisma, [
    { id: P1, amount: 10, price: 12_345 },
    { id: P2, amount: 1, price: 2_000_000_000 },
    { id: P3, amount: 0 },
    { id: P4, amount: 500, price: 1 },
  ]);
  await createTestUser(prisma, A);
  await createTestUser(prisma, B);
});
afterAll(async () => {
  await prisma.$disconnect();
});

const itemOf = async (userId: string, productId: number) =>
  prisma.cartItem.findFirstOrThrow({ where: { productId, cart: { userId } } });
const snapshot = () => prisma.cartItem.findMany({ orderBy: { id: "asc" } });

describe("getMyCart", () => {
  it("brak rekordu koszyka = pusty koszyk i suma 0 (bez tworzenia koszyka przy odczycie)", async () => {
    expect(await getCartForUser(prisma, A)).toEqual({ items: [], total: 0, hasProblems: false });
    expect(await prisma.cart.count()).toBe(0);
  });

  it("cena i suma z aktualnych danych produktów, w groszach (także powyżej Int)", async () => {
    await addProductForUser(prisma, A, P1);
    await addProductForUser(prisma, A, P1);
    await addProductForUser(prisma, A, P2);
    const cart = await getCartForUser(prisma, A);
    expect(cart.items.map((i) => [i.productId, i.quantity, i.unitPrice, i.lineTotal])).toEqual([
      [P1, 2, 12_345, 24_690],
      [P2, 1, 2_000_000_000, 2_000_000_000],
    ]);
    expect(cart.total).toBe(2_000_024_690);
    await prisma.product.update({ where: { id: P1 }, data: { price: 100 } });
    expect((await getCartForUser(prisma, A)).total).toBe(2_000_000_200); // nowa cena, nic nie utrwalone w koszyku
  });

  it("po spadku stanu pozycja jest oznaczona do korekty; można ją zmniejszyć lub usunąć", async () => {
    for (let i = 0; i < 5; i++) await addProductForUser(prisma, A, P1);
    await prisma.product.update({ where: { id: P1 }, data: { amount: 3 } });
    let cart = await getCartForUser(prisma, A);
    expect(cart.items[0]).toMatchObject({ quantity: 5, stock: 3, problem: "over_stock" });
    expect(cart.hasProblems).toBe(true);
    expect(await setQuantityForUser(prisma, A, cart.items[0].itemId, 3)).toEqual({ ok: true });
    cart = await getCartForUser(prisma, A);
    expect(cart.items[0].problem).toBeNull();

    await prisma.product.update({ where: { id: P1 }, data: { amount: 0 } });
    cart = await getCartForUser(prisma, A);
    expect(cart.items[0].problem).toBe("unavailable");
    expect(await removeItemForUser(prisma, A, cart.items[0].itemId)).toEqual({ ok: true });
  });
});

describe("addProduct", () => {
  it("tworzy koszyk przy pierwszym zapisie, kolejne dodanie zwiększa ilość bez duplikatu", async () => {
    expect(await addProductForUser(prisma, A, P1)).toEqual({ ok: true, quantity: 1 });
    expect(await addProductForUser(prisma, A, String(P1))).toEqual({ ok: true, quantity: 2 });
    expect(await prisma.cart.count({ where: { userId: A } })).toBe(1);
    expect(await prisma.cartItem.count()).toBe(1);
  });

  it.each([
    ["nieistniejący produkt", 999_999, "not_found"],
    ["produkt niedostępny", P3, "unavailable"],
    ["błędne ID", "abc", "invalid"],
    ["ID 0", 0, "invalid"],
    ["ID ułamkowe", 1.5, "invalid"],
  ])("odrzuca: %s, bez zmian i bez pustego koszyka", async (_n, id, code) => {
    expect(await addProductForUser(prisma, A, id)).toMatchObject({ ok: false, code });
    expect(await prisma.cart.count()).toBe(0);
  });

  it("nie przekracza stanu ani limitu 99", async () => {
    expect((await addProductForUser(prisma, A, P2)).ok).toBe(true);
    expect(await addProductForUser(prisma, A, P2)).toMatchObject({ ok: false, code: "stock" });
    await addProductForUser(prisma, A, P4);
    await setQuantityForUser(prisma, A, (await itemOf(A, P4)).id, 99);
    expect(await addProductForUser(prisma, A, P4)).toMatchObject({ ok: false, code: "limit" });
    expect((await itemOf(A, P4)).quantity).toBe(99);
  });

  it("dwa równoległe dodania przy dostępnym stanie: +2, jedna pozycja, jeden koszyk", async () => {
    const c1 = createTestClient();
    const c2 = createTestClient();
    try {
      const results = await Promise.all([addProductForUser(c1, A, P1), addProductForUser(c2, A, P1)]);
      expect(results.every((r) => r.ok)).toBe(true);
      expect((await itemOf(A, P1)).quantity).toBe(2);
      expect(await prisma.cart.count({ where: { userId: A } })).toBe(1);
      expect(await prisma.cartItem.count()).toBe(1);
    } finally {
      await Promise.all([c1.$disconnect(), c2.$disconnect()]);
    }
  });

  it("dwa równoległe dodania przy jednej wolnej sztuce: dokładnie jedno powodzenie", async () => {
    const c1 = createTestClient();
    const c2 = createTestClient();
    try {
      const results = await Promise.all([addProductForUser(c1, A, P2), addProductForUser(c2, A, P2)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.find((r) => !r.ok)).toMatchObject({ code: "stock" });
      expect((await itemOf(A, P2)).quantity).toBe(1);
      expect(await prisma.cartItem.count()).toBe(1);
    } finally {
      await Promise.all([c1.$disconnect(), c2.$disconnect()]);
    }
  });

  it("10 równoległych dodań przy limicie 99 (start 95): ilość dokładnie 99, bez duplikatów", async () => {
    await addProductForUser(prisma, A, P4);
    await setQuantityForUser(prisma, A, (await itemOf(A, P4)).id, 95);
    const results = await Promise.all(Array.from({ length: 10 }, () => addProductForUser(prisma, A, P4)));
    expect(results.filter((r) => r.ok)).toHaveLength(4);
    expect((await itemOf(A, P4)).quantity).toBe(99);
    expect(await prisma.cartItem.count()).toBe(1);
  });
});

describe("setQuantity / removeItem", () => {
  it.each([
    ["zero", "0"],
    ["ujemna", "-1"],
    ["ułamek", "1.5"],
    ["ponad limit", "100"],
    ["ponad stan", "11"],
    ["tekst", "abc"],
  ])("błędna ilość (%s) nie zmienia koszyka", async (_n, q) => {
    await addProductForUser(prisma, A, P1);
    const before = await snapshot();
    const r = await setQuantityForUser(prisma, A, before[0].id, q);
    expect(r).toMatchObject({ ok: false, field: "quantity" });
    expect(await snapshot()).toEqual(before);
  });

  it("użytkownik A nie zmienia ani nie usuwa pozycji B; odpowiedź jak dla nieistniejącego ID", async () => {
    await addProductForUser(prisma, B, P1);
    const bItem = await itemOf(B, P1);
    const before = await snapshot();

    const foreign = await setQuantityForUser(prisma, A, bItem.id, 5);
    const missing = await setQuantityForUser(prisma, A, 2_000_000_000, 5);
    expect(foreign).toEqual(missing);
    expect(foreign).toMatchObject({ ok: false, code: "not_found" });
    expect(await removeItemForUser(prisma, A, bItem.id)).toEqual(await removeItemForUser(prisma, A, 2_000_000_000));
    expect(await snapshot()).toEqual(before); // koszyk B bez zmian
    expect(await getCartForUser(prisma, A)).toEqual({ items: [], total: 0, hasProblems: false });
  });

  it("własna pozycja: zmiana ilości i usunięcie", async () => {
    await addProductForUser(prisma, A, P1);
    const item = await itemOf(A, P1);
    expect(await setQuantityForUser(prisma, A, String(item.id), "7")).toEqual({ ok: true });
    expect((await itemOf(A, P1)).quantity).toBe(7);
    expect(await removeItemForUser(prisma, A, item.id)).toEqual({ ok: true });
    expect(await removeItemForUser(prisma, A, item.id)).toMatchObject({ ok: false, code: "not_found" });
    expect(await prisma.cart.count({ where: { userId: A } })).toBe(1); // koszyk zostaje (pusty)
  });
});

describe("ograniczenia SQL z pominięciem walidatora", () => {
  it("baza odrzuca ilość 0 i 100 oraz duplikat pary koszyk/produkt", async () => {
    await addProductForUser(prisma, A, P1);
    const item = await itemOf(A, P1);
    await expect(prisma.$executeRawUnsafe(`UPDATE "CartItem" SET quantity = 0 WHERE id = ${item.id}`)).rejects.toThrow();
    await expect(prisma.$executeRawUnsafe(`UPDATE "CartItem" SET quantity = 100 WHERE id = ${item.id}`)).rejects.toThrow();
    await expect(
      prisma.$executeRawUnsafe(`INSERT INTO "CartItem"("cartId","productId",quantity) VALUES (${item.cartId}, ${P1}, 1)`),
    ).rejects.toThrow();
    await expect(prisma.$executeRawUnsafe(`INSERT INTO "Cart"("userId","updatedAt") VALUES ('${A}', now())`)).rejects.toThrow();
    expect((await itemOf(A, P1)).quantity).toBe(1);
  });
});
