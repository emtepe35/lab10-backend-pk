import "server-only";
import type { OrderStatus, PrismaClient } from "../generated/prisma/client.ts";
import { parseId } from "../cart/validation.ts";

// Rozszerzenie: historia użytkownika. Wyłącznie zamówienia właściciela (userId z sesji) i utrwalone wartości
// (snapshot nazwy, kodu i ceny), bez odczytu aktualnych danych produktu.

export interface OrderSummary {
  id: number;
  number: string;
  status: OrderStatus;
  createdAt: string;
  total: bigint;
  itemCount: number;
}

export interface OrderDetails extends Omit<OrderSummary, "itemCount"> {
  items: {
    id: number;
    productId: number | null;
    productName: string;
    productCode: string;
    quantity: number;
    unitPrice: number;
    lineTotal: bigint;
  }[];
}

export async function listOrdersForUser(db: PrismaClient, userId: string): Promise<OrderSummary[]> {
  const rows = await db.order.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, number: true, status: true, createdAt: true, total: true, _count: { select: { items: true } } },
  });
  return rows.map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    total: o.total,
    itemCount: o._count.items,
  }));
}

/** Szczegóły zamówienia; cudze i nieistniejące ID dają ten sam wynik: null. */
export async function getOrderForUser(db: PrismaClient, userId: string, rawId: unknown): Promise<OrderDetails | null> {
  const id = parseId(rawId);
  if (id === null) return null;
  const o = await db.order.findFirst({
    where: { id, userId },
    select: {
      id: true,
      number: true,
      status: true,
      createdAt: true,
      total: true,
      items: {
        orderBy: { id: "asc" },
        select: { id: true, productId: true, productName: true, productCode: true, quantity: true, unitPrice: true, lineTotal: true },
      },
    },
  });
  return o && { ...o, createdAt: o.createdAt.toISOString() };
}
