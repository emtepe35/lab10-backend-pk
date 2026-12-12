import type { OrderStatus } from "../generated/prisma/client.ts";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Oczekuje na płatność",
  PAID: "Opłacone",
  SHIPPED: "Wysłane",
  CANCELLED: "Anulowane",
};
