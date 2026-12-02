import type { Prisma } from "../lib/generated/prisma/client.ts";
import { nameSortKey } from "../lib/products/sort-key.ts";
import type { Product } from "../lib/products/types.ts";

export const CATEGORIES = [
  { code: "cpu", name: "Procesory" },
  { code: "gpu", name: "Karty graficzne" },
  { code: "ram", name: "Pamięci RAM" },
  { code: "disk", name: "Dyski" },
];

// deterministyczne zamówienia demonstracyjne (rozszerzenie): [numer, status, data, [[productId, ilość], ...]]
const ORDERS = [
  ["ORD-000001", "PAID", "2026-01-10T10:00:00.000Z", [[1, 2], [2, 1]]],
  ["ORD-000002", "SHIPPED", "2026-02-14T12:30:00.000Z", [[3, 1], [7, 3], [9, 1]]],
  ["ORD-000003", "PENDING", "2026-03-01T08:15:00.000Z", [[4, 5]]],
  ["ORD-000004", "CANCELLED", "2026-03-20T16:45:00.000Z", [[5, 1], [8, 2]]],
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

/** Fikcyjny użytkownik, koszyk i 4 zamówienia (rozszerzenia). Wymaga produktów 1–10. */
export async function seedDemo(tx: Prisma.TransactionClient, products: Product[]) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const user = await tx.user.upsert({
    where: { id: "user_demo_1" },
    update: {},
    create: { id: "user_demo_1", name: "Jan Przykładowy", email: "jan.przykladowy@example.test", emailVerified: true },
  });
  const cart = await tx.cart.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
  for (const [productId, quantity] of [[2, 1], [10, 3]]) {
    await tx.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      update: { quantity },
      create: { cartId: cart.id, productId, quantity },
    });
  }
  for (const [number, status, createdAt, lines] of ORDERS) {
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
        userId: user.id,
        createdAt: new Date(createdAt),
        total: items.reduce((t, i) => t + i.lineTotal, 0n),
        items: { create: items },
      },
    });
  }
}
