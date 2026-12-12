import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import LoginRequired from "@/components/auth/LoginRequired";
import { getPrisma } from "@/lib/db";
import { formatDate, formatPrice } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/orders/labels";
import { getOrderForUser } from "@/lib/orders/repository";
import { safeReturnPath } from "@/lib/return-path";
import { getCurrentUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Zamówienie" };

export default async function OrderPage({ params }: PageProps<"/order-history/[id]">) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) {
    return <LoginRequired title="Zamówienie" text="Zaloguj się, aby zobaczyć zamówienie." returnTo={safeReturnPath(`/order-history/${id}`)} />;
  }
  // zapytanie z warunkiem id AND userId: cudze i nieistniejące zamówienie -> ta sama strona 404
  const order = await getOrderForUser(getPrisma(), userId, id);
  if (!order) notFound();

  return (
    <>
      <h1>Zamówienie {order.number}</h1>
      <p>
        Data: <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time> · Status: {ORDER_STATUS_LABELS[order.status]}
      </p>
      <table className="w-full border-collapse bg-white text-left">
        <thead>
          <tr className="border-b border-slate-300">
            <th className="p-2">Produkt (z chwili zakupu)</th>
            <th className="p-2">Kod</th>
            <th className="p-2 text-right">Cena jedn.</th>
            <th className="p-2 text-right">Ilość</th>
            <th className="p-2 text-right">Wartość</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.id} className="border-b border-slate-200">
              <td className="p-2">
                {i.productId !== null ? <Link href={`/product-list/${i.productId}`}>{i.productName}</Link> : i.productName}
                {i.productId === null && <span className="text-sm text-slate-600"> (produkt usunięty z katalogu)</span>}
              </td>
              <td className="p-2">{i.productCode}</td>
              <td className="p-2 text-right">{formatPrice(i.unitPrice)}</td>
              <td className="p-2 text-right">{i.quantity}</td>
              <td className="p-2 text-right">{formatPrice(i.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-right text-lg font-bold">Suma: {formatPrice(order.total)}</p>
      <p className="text-sm text-slate-600">Nazwy, kody i ceny są zapisane w chwili zamówienia i nie zmieniają się razem z katalogiem.</p>
      <p>
        <Link href="/order-history">← Wróć do historii</Link>
      </p>
    </>
  );
}
