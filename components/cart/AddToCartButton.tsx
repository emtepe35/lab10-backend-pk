"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import { addProductAction, type ActionState } from "@/app/basket/actions";

/**
 * Przycisk widoczny także dla niezalogowanych: o dostępie decyduje serwer (akcja sprawdza sesję),
 * ukrycie przycisku nie byłoby zabezpieczeniem.
 */
export default function AddToCartButton({ productId, available }: { productId: number; available: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addProductAction, null);
  const msgId = useId();

  return (
    <form action={action} className="mt-2">
      <input type="hidden" name="productId" value={productId} />
      <button
        type="submit"
        className="button disabled:opacity-60"
        disabled={pending || !available}
        aria-busy={pending}
        aria-describedby={state ? msgId : undefined}
      >
        {!available ? "Niedostępny" : pending ? "Dodawanie…" : "Dodaj do koszyka"}
      </button>
      {state && (
        <p id={msgId} role={state.ok ? "status" : "alert"} className={`mt-1 mb-0 text-sm ${state.ok ? "text-green-800" : "text-red-700"}`}>
          {state.message}{" "}
          {state.ok && <Link href="/basket">Przejdź do koszyka</Link>}
        </p>
      )}
    </form>
  );
}
