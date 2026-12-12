import "server-only";
import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import type { Failure, Result } from "../cart/types.ts";
import { parseRequestKey } from "../cart/validation.ts";

// Rozszerzenie: checkout transakcyjny. Jedna transakcja: blokada koszyka właściciela, idempotencja po
// kluczu żądania, warunkowe zmniejszenie stanu z aktualną ceną (snapshot), zamówienie i wyczyszczenie koszyka.

const fail = (code: Failure["code"], message: string, field?: Failure["field"]): Failure => ({ ok: false, code, message, field });

class Rejected extends Error {
  constructor(readonly result: Failure) {
    super(result.message);
  }
}

export type CheckoutResult = Result<{ orderId: number; number: string; repeated: boolean }>;

async function findByKey(db: PrismaClient | Prisma.TransactionClient, userId: string, requestKey: string) {
  return db.order.findUnique({
    where: { userId_requestKey: { userId, requestKey } },
    select: { id: true, number: true },
  });
}

export async function checkoutForUser(db: PrismaClient, userId: string, rawRequestKey: unknown): Promise<CheckoutResult> {
  const requestKey = parseRequestKey(rawRequestKey);
  if (requestKey === null) return fail("invalid", "Niepoprawny klucz żądania – odśwież koszyk i spróbuj ponownie.", "requestKey");

  try {
    return await db.$transaction(async (tx) => {
      // 1. blokada koszyka właściciela: równoległe checkouty i zmiany tego koszyka czekają
      const carts = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;

      // 2. idempotencja (po blokadzie widać zamówienie zatwierdzone przez równoległe to samo żądanie)
      const existing = await findByKey(tx, userId, requestKey);
      if (existing) return { ok: true as const, orderId: existing.id, number: existing.number, repeated: true };

      if (carts.length === 0) throw new Rejected(fail("empty", "Koszyk jest pusty."));
      const cartId = carts[0].id;
      const items = await tx.$queryRaw<{ id: number; productId: number; quantity: number }[]>`
        SELECT id, "productId", quantity FROM "CartItem" WHERE "cartId" = ${cartId}::int ORDER BY "productId" FOR UPDATE`;
      if (items.length === 0) throw new Rejected(fail("empty", "Koszyk jest pusty."));

      // 3. warunkowe zmniejszenie stanu; RETURNING daje aktualną nazwę, kod i cenę (snapshot) z zablokowanego wiersza.
      //    Stała kolejność (productId) ogranicza zakleszczenia między równoległymi checkoutami.
      const lines: Prisma.OrderItemCreateWithoutOrderInput[] = [];
      let total = 0n;
      for (const it of items) {
        const rows = await tx.$queryRaw<{ name: string; code: string; price: number }[]>`
          UPDATE "Product" SET amount = amount - ${it.quantity}::int
          WHERE id = ${it.productId}::int AND amount >= ${it.quantity}::int
          RETURNING name, code, price`;
        if (rows.length !== 1) {
          const p = await tx.product.findUnique({ where: { id: it.productId }, select: { name: true, amount: true } });
          throw new Rejected(
            fail("stock", `Za mało sztuk: ${p?.name ?? "produkt"} (w koszyku ${it.quantity}, dostępne ${p?.amount ?? 0}). Popraw koszyk.`),
          );
        }
        const { name, code, price } = rows[0];
        const lineTotal = BigInt(price) * BigInt(it.quantity);
        total += lineTotal;
        lines.push({
          product: { connect: { id: it.productId } },
          productName: name,
          productCode: code,
          quantity: it.quantity,
          unitPrice: price,
          lineTotal,
        });
      }

      // 4. unikalny numer z sekwencji (migracja checkout) i zamówienie z kluczem żądania
      const [{ n }] = await tx.$queryRaw<{ n: number }[]>`SELECT nextval('order_number_seq')::int AS n`;
      const order = await tx.order.create({
        data: { number: `ORD-${String(n).padStart(6, "0")}`, userId, requestKey, total, items: { create: lines } },
        select: { id: true, number: true },
      });

      // 5. wyczyszczenie właściwego koszyka: dokładnie zamówione (zablokowane) pozycje
      await tx.cartItem.deleteMany({ where: { cartId, id: { in: items.map((i) => i.id) } } });

      return { ok: true as const, orderId: order.id, number: order.number, repeated: false };
    });
  } catch (e) {
    if (e instanceof Rejected) return e.result;
    // wyścig tego samego klucza bez koszyka do zablokowania: drugi INSERT trafia w UNIQUE(userId, requestKey)
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const existing = await findByKey(db, userId, requestKey);
      if (existing) return { ok: true, orderId: existing.id, number: existing.number, repeated: true };
    }
    throw e;
  }
}
