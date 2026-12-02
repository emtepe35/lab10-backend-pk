import type { PrismaClient } from "../generated/prisma/client.ts";
import { MAX_ID, parseProductId } from "./route-params.ts";

// Operacje zapisu stanu – lokalne (skrypty i testy), bez publicznego API (autoryzacja dopiero w Lab 09).

/** Ustawia amount jednego istniejącego produktu; wymaga dokładnie jednego zmienionego rekordu. */
export async function setAmount(prisma: PrismaClient, rawId: string, rawAmount: string) {
  const id = parseProductId(rawId);
  if (id === null) throw new Error(`Niepoprawne id: ${rawId}`);
  if (!/^(0|[1-9]\d*)$/.test(rawAmount) || Number(rawAmount) > MAX_ID) {
    throw new Error(`Niepoprawny stan (0..${MAX_ID}): ${rawAmount}`);
  }
  const amount = Number(rawAmount);

  return prisma.$transaction(async (tx) => {
    const before = await tx.product.findUnique({ where: { id }, select: { amount: true } });
    if (!before) throw new Error(`Brak produktu o id ${id}`);
    const { count } = await tx.product.updateMany({ where: { id }, data: { amount } });
    if (count !== 1) throw new Error(`Oczekiwano 1 zmienionego rekordu, zmieniono ${count}`);
    return { id, before: before.amount, after: amount };
  });
}

/**
 * Atomowa rezerwacja: jedno UPDATE z warunkiem amount >= quantity (bez osobnego odczytu).
 * Zwraca true, gdy stan został pobrany; false, gdy zabrakło sztuk.
 */
export async function reserveStock(prisma: PrismaClient, productId: number, quantity: number): Promise<boolean> {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error("Ilość musi być dodatnia");
  const { count } = await prisma.product.updateMany({
    where: { id: productId, amount: { gte: quantity } },
    data: { amount: { decrement: quantity } },
  });
  return count === 1;
}
