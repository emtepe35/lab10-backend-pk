import type { Metadata } from "next";
import Link from "next/link";
import LoginRequired from "@/components/auth/LoginRequired";
import { getPrisma } from "@/lib/db";
import { formatDate, formatPrice } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/orders/labels";
import { listOrdersForUser } from "@/lib/orders/repository";
import { getCurrentUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Historia zamówień" };

export default async function OrderHistoryPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    return <LoginRequired title="Historia zamówień" text="Zaloguj się, aby zobaczyć swoje zamówienia." returnTo="/order-history" />;
  }
  const orders = await listOrdersForUser(getPrisma(), userId);

  return (
    <>
      <h1>Historia zamówień</h1>
      {orders.length === 0 ? (
        <p className="notice">Nie masz jeszcze żadnych zamówień.</p>
      ) : (
        <table className="w-full border-collapse rounded-lg bg-white text-left">
          <thead>
            <tr className="border-b border-slate-300">
              <th className="p-2">Numer</th>
              <th className="p-2">Data</th>
              <th className="p-2">Status</th>
              <th className="p-2">Pozycje</th>
              <th className="p-2 text-right">Wartość</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-slate-200">
                <td className="p-2">
                  <Link href={`/order-history/${o.id}`}>{o.number}</Link>
                </td>
                <td className="p-2">
                  <time dateTime={o.createdAt}>{formatDate(o.createdAt)}</time>
                </td>
                <td className="p-2">{ORDER_STATUS_LABELS[o.status]}</td>
                <td className="p-2">{o.itemCount}</td>
                <td className="p-2 text-right font-semibold">{formatPrice(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
