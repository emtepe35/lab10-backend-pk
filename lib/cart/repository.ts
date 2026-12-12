import "server-only";
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { PRODUCT_TYPES, type ProductType } from "../products/types.ts";
import type { CartLine, CartView, Failure, Result } from "./types.ts";
import { MAX_QUANTITY, parseId, parseQuantity } from "./validation.ts";

// Moduł danych koszyka. userId pochodzi WYŁĄCZNIE z sesji (lib/session.ts -> akcje w app/basket/actions.ts);
// każda funkcja ogranicza zapytanie do koszyka tego użytkownika w tym samym poleceniu SQL co odczyt/zmiana.

type Db = PrismaClient | Prisma.TransactionClient;

const fail = (code: Failure["code"], message: string, field?: Failure["field"]): Failure => ({ ok: false, code, message, field });
const NOT_FOUND = fail("not_found", "Nie znaleziono tej pozycji w Twoim koszyku.", "itemId");

/** Odrzucenie w transakcji: wycofuje zmiany (np. świeżo utworzony koszyk) i niesie kontrolowany rezultat. */
class Rejected extends Error {
  constructor(readonly result: Failure) {
    super(result.message);
  }
}

function toSafeNumber(v: bigint): number {
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Wartość koszyka poza bezpiecznym zakresem");
  return Number(v);
}

/** getMyCart: koszyk właściciela; brak rekordu = pusty koszyk i suma 0. Ceny i suma z aktualnych danych produktów. */
export async function getCartForUser(db: Db, userId: string): Promise<CartView> {
  const cart = await db.cart.findUnique({
    where: { userId },
    select: {
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          quantity: true,
          product: {
            select: { id: true, name: true, image: true, price: true, amount: true, category: { select: { code: true } } },
          },
        },
      },
    },
  });

  let total = 0n;
  const items: CartLine[] = (cart?.items ?? []).map((i) => {
    const p = i.product;
    const type = p.category.code as ProductType;
    if (!PRODUCT_TYPES.includes(type)) throw new Error(`Nieznana kategoria w bazie: ${p.category.code}`);
    // BigInt: cena (do 2^31-1 gr) * ilość i suma pozycji liczone bez utraty dokładności
    const line = BigInt(p.price) * BigInt(i.quantity);
    total += line;
    return {
      itemId: i.id,
      productId: p.id,
      name: p.name,
      image: p.image,
      type,
      unitPrice: p.price,
      quantity: i.quantity,
      lineTotal: toSafeNumber(line),
      stock: p.amount,
      problem: p.amount === 0 ? "unavailable" : i.quantity > p.amount ? "over_stock" : null,
    };
  });

  return { items, total: toSafeNumber(total), hasProblems: items.some((i) => i.problem !== null) };
}

/**
 * addProduct: +1 sztuka, atomowo. Koszyk tworzony przy pierwszym zapisie (INSERT ... ON CONFLICT),
 * pozycja przez INSERT ... ON CONFLICT DO UPDATE z warunkiem: wynik <= 99 i <= aktualny stan.
 * Równoległe wywołania: drugie czeka na blokadę wiersza i sprawdza warunek na aktualnej ilości.
 */
export async function addProductForUser(db: PrismaClient, userId: string, rawProductId: unknown): Promise<Result<{ quantity: number }>> {
  const productId = parseId(rawProductId);
  if (productId === null) return fail("invalid", "Niepoprawny identyfikator produktu.", "productId");

  try {
    return await db.$transaction(async (tx) => {
      const [cart] = await tx.$queryRaw<{ id: number }[]>`
        INSERT INTO "Cart" ("userId", "updatedAt") VALUES (${userId}, now())
        ON CONFLICT ("userId") DO UPDATE SET "updatedAt" = now()
        RETURNING id`;

      const rows = await tx.$queryRaw<{ quantity: number }[]>`
        INSERT INTO "CartItem" ("cartId", "productId", quantity)
        SELECT ${cart.id}::int, p.id, 1 FROM "Product" p WHERE p.id = ${productId}::int AND p.amount >= 1
        ON CONFLICT ("cartId", "productId") DO UPDATE
          SET quantity = "CartItem".quantity + 1
          WHERE "CartItem".quantity + 1 <= ${MAX_QUANTITY}::int
            AND "CartItem".quantity + 1 <= (SELECT amount FROM "Product" WHERE id = "CartItem"."productId")
        RETURNING quantity`;
      if (rows.length === 1) return { ok: true as const, quantity: rows[0].quantity };

      // nic nie zapisano – ustalenie powodu (tylko odczyt, decyzja już zapadła)
      const product = await tx.product.findUnique({ where: { id: productId }, select: { amount: true } });
      const item = await tx.cartItem.findUnique({
        where: { cartId_productId: { cartId: cart.id, productId } },
        select: { quantity: true },
      });
      if (!product) throw new Rejected(fail("not_found", "Taki produkt nie istnieje.", "productId"));
      if (product.amount === 0) throw new Rejected(fail("unavailable", "Produkt jest niedostępny.", "productId"));
      if (item && item.quantity >= MAX_QUANTITY) {
        throw new Rejected(fail("limit", `W koszyku jest już maksymalnie ${MAX_QUANTITY} szt. tego produktu.`, "productId"));
      }
      throw new Rejected(fail("stock", `Brak kolejnych sztuk w magazynie (dostępne: ${product.amount}).`, "productId"));
    });
  } catch (e) {
    if (e instanceof Rejected) return e.result;
    throw e;
  }
}

/** setQuantity: zwalidowana ilość 1..99, nie większa niż stan; tylko pozycja z koszyka właściciela (jedno UPDATE). */
export async function setQuantityForUser(db: PrismaClient, userId: string, rawItemId: unknown, rawQuantity: unknown): Promise<Result> {
  const itemId = parseId(rawItemId);
  if (itemId === null) return NOT_FOUND;
  const q = parseQuantity(rawQuantity);
  if (!q.ok) return fail("invalid", q.message, "quantity");

  const count = await db.$executeRaw`
    UPDATE "CartItem" ci SET quantity = ${q.value}::int
    FROM "Cart" c, "Product" p
    WHERE ci.id = ${itemId}::int
      AND c.id = ci."cartId" AND c."userId" = ${userId}
      AND p.id = ci."productId" AND p.amount >= ${q.value}::int`;
  if (count === 1) return { ok: true };

  // własna pozycja istnieje? (cudza i nieistniejąca dają tę samą odpowiedź)
  const own = await db.cartItem.findFirst({
    where: { id: itemId, cart: { userId } },
    select: { product: { select: { amount: true } } },
  });
  if (!own) return NOT_FOUND;
  return fail(
    "stock",
    own.product.amount === 0
      ? "Produkt jest obecnie niedostępny – usuń pozycję z koszyka."
      : `W magazynie jest tylko ${own.product.amount} szt.`,
    "quantity",
  );
}

/** removeItem: usuwa tylko pozycję z koszyka właściciela (jedno DELETE z warunkiem właściciela). */
export async function removeItemForUser(db: PrismaClient, userId: string, rawItemId: unknown): Promise<Result> {
  const itemId = parseId(rawItemId);
  if (itemId === null) return NOT_FOUND;
  const count = await db.$executeRaw`
    DELETE FROM "CartItem" ci USING "Cart" c
    WHERE ci.id = ${itemId}::int AND c.id = ci."cartId" AND c."userId" = ${userId}`;
  return count === 1 ? { ok: true } : NOT_FOUND;
}
