import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import LoginRequired from "@/components/auth/LoginRequired";
import CheckoutForm from "@/components/cart/CheckoutForm";
import QuantityForm from "@/components/cart/QuantityForm";
import RemoveItemButton from "@/components/cart/RemoveItemButton";
import { getCartForUser } from "@/lib/cart/repository";
import { getPrisma } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { TYPE_LABELS } from "@/lib/products/labels";
import { getCurrentUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Koszyk" };

export default async function BasketPage() {
  // getMyCart(): właściciel wyłącznie z sesji bieżącego żądania (headers() => strona dynamiczna, bez wspólnego cache)
  const userId = await getCurrentUserId();
  if (!userId) {
    return <LoginRequired title="Koszyk" text="Zaloguj się, aby zobaczyć swój koszyk." returnTo="/basket" />;
  }
  // awaria bazy odrzuca Promise -> error.tsx (nie pusty koszyk)
  const cart = await getCartForUser(getPrisma(), userId);

  if (cart.items.length === 0) {
    return (
      <>
        <h1>Koszyk</h1>
        <div className="notice">
          <p>Twój koszyk jest pusty.</p>
          <p className="mb-0 font-semibold">Suma: {formatPrice(0)}</p>
        </div>
        <p className="mt-4">
          <Link href="/product-list" className="button">
            Przejdź do katalogu
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>Koszyk</h1>
      <ul className="grid gap-3">
        {cart.items.map((i) => (
          <li key={i.itemId} className="grid gap-3 rounded-lg border border-slate-300 bg-white p-3 sm:grid-cols-[8rem_1fr_auto]">
            <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-slate-200">
              <Image src={i.image} alt={`${i.name} – ${TYPE_LABELS[i.type]}, ilustracja poglądowa`} fill sizes="128px" className="object-cover" />
            </div>
            <div>
              <h2 className="mb-1 text-base font-semibold">
                <Link href={`/product-list/${i.productId}`}>{i.name}</Link>
              </h2>
              <p className="mb-1">Cena jednostkowa: {formatPrice(i.unitPrice)}</p>
              <QuantityForm key={`${i.itemId}-${i.quantity}`} itemId={i.itemId} quantity={i.quantity} label={i.name} />
              {i.problem === "unavailable" && (
                <p role="status" className="mt-1 mb-0 text-sm font-medium text-red-700">
                  Produkt jest teraz niedostępny – usuń pozycję.
                </p>
              )}
              {i.problem === "over_stock" && (
                <p role="status" className="mt-1 mb-0 text-sm font-medium text-amber-900">
                  W magazynie zostało tylko {i.stock} szt. – zmniejsz ilość.
                </p>
              )}
            </div>
            <div className="flex flex-col items-end justify-between gap-2">
              <p className="mb-0 font-bold">{formatPrice(i.lineTotal)}</p>
              <RemoveItemButton itemId={i.itemId} label={i.name} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-right text-lg font-bold" aria-live="polite">
        Suma: {formatPrice(cart.total)}
      </p>
      <p className="text-right text-sm text-slate-600">
        Ceny i suma według aktualnego cennika. Koszyk nie rezerwuje towaru – dostępność sprawdzamy przy zamówieniu.
      </p>
      <div className="text-right">
        <CheckoutForm requestKey={crypto.randomUUID()} disabled={cart.hasProblems} />
      </div>
    </>
  );
}
