import type { Prisma } from "../lib/generated/prisma/client.ts";
import { nameSortKey } from "../lib/products/sort-key.ts";
import type { Product } from "../lib/products/types.ts";

export const CATEGORIES = [
  { code: "cpu", name: "Procesory" },
  { code: "gpu", name: "Karty graficzne" },
  { code: "ram", name: "Pamięci RAM" },
  { code: "disk", name: "Dyski" },
];

// fikcyjni użytkownicy demonstracyjni (bez kont OAuth i sesji – te tworzy wyłącznie Better Auth)
export const DEMO_USERS = [
  { id: "user_demo_1", name: "Jan Przykładowy", email: "jan.przykladowy@example.test" },
  { id: "user_demo_2", name: "Anna Testowa", email: "anna.testowa@example.test" },
] as const;

// deterministyczne zamówienia demonstracyjne (rozszerzenie): [numer, właściciel, status, data, [[productId, ilość], ...]]
const ORDERS = [
  ["ORD-000001", "user_demo_1", "PAID", "2026-01-10T10:00:00.000Z", [[1, 2], [2, 1]]],
  ["ORD-000002", "user_demo_1", "SHIPPED", "2026-02-14T12:30:00.000Z", [[3, 1], [7, 3], [9, 1]]],
  ["ORD-000003", "user_demo_1", "PENDING", "2026-03-01T08:15:00.000Z", [[4, 5]]],
  ["ORD-000004", "user_demo_1", "CANCELLED", "2026-03-20T16:45:00.000Z", [[5, 1], [8, 2]]],
  ["ORD-000005", "user_demo_2", "PAID", "2026-04-02T09:00:00.000Z", [[6, 1], [10, 2]]],
  ["ORD-000006", "user_demo_2", "SHIPPED", "2026-05-11T14:20:00.000Z", [[11, 1]]],
] as const;

/** Kategorie + produkty (upsert po code / id). Wywoływane wewnątrz transakcji. */
export async function seedCatalog(tx: Prisma.TransactionClient, products: Product[]) {
  const ids = new Map<string, number>();
  for (const c of CATEGORIES) {
    const row = await tx.category.upsert({ where: { code: c.code }, update: { name: c.name }, create: c });
    ids.set(c.code, row.id);
  }
  for (const p of products) {
    const data = {
      code: p.code,
      name: p.name,
      nameSortKey: nameSortKey(p.name), // wspólna funkcja z Lab 06
      description: p.description,
      image: p.image,
      price: p.price,
      amount: p.amount,
      date: new Date(p.date),
      categoryId: ids.get(p.type)!,
    };
    await tx.product.upsert({ where: { id: p.id }, update: data, create: { id: p.id, ...data } });
  }
}

/** Dwóch fikcyjnych użytkowników, koszyk pierwszego i 6 zamówień (rozszerzenia). Wymaga produktów 1–11.
 *  Tylko upsert: niczego nie kasuje (użytkownicy i sesje z logowania zostają nietknięte). */
export async function seedDemo(tx: Prisma.TransactionClient, products: Product[]) {
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const u of DEMO_USERS) {
    await tx.user.upsert({ where: { id: u.id }, update: {}, create: { ...u, emailVerified: true } });
  }
  const cart = await tx.cart.upsert({ where: { userId: DEMO_USERS[0].id }, update: {}, create: { userId: DEMO_USERS[0].id } });
  for (const [productId, quantity] of [[2, 1], [10, 3]]) {
    await tx.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      update: { quantity },
      create: { cartId: cart.id, productId, quantity },
    });
  }
  for (const [number, userId, status, createdAt, lines] of ORDERS) {
    const items = lines.map(([productId, quantity]) => {
      const p = byId.get(productId)!;
      return { productId, productName: p.name, productCode: p.code, quantity, unitPrice: p.price, lineTotal: BigInt(p.price) * BigInt(quantity) };
    });
    // update: {} – istniejące zamówienie (snapshot) nie jest nadpisywane
    await tx.order.upsert({
      where: { number },
      update: {},
      create: {
        number,
        status,
        userId,
        createdAt: new Date(createdAt),
        total: items.reduce((t, i) => t + i.lineTotal, 0n),
        items: { create: items },
      },
    });
  }
}
