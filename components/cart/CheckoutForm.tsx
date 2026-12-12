"use client";

import { useActionState } from "react";
import { checkoutAction, type ActionState } from "@/app/basket/actions";

/**
 * Rozszerzenie: checkout. requestKey (UUID) powstaje na serwerze przy renderowaniu koszyka;
 * ponowne wysłanie tego samego formularza (podwójne kliknięcie, retry) nie tworzy drugiego zamówienia.
 */
export default function CheckoutForm({ requestKey, disabled }: { requestKey: string; disabled: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(checkoutAction, null);

  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="requestKey" value={requestKey} />
      <button type="submit" className="button disabled:opacity-60" disabled={pending || disabled} aria-busy={pending}>
        {pending ? "Składanie zamówienia…" : "Złóż zamówienie"}
      </button>
      {disabled && <p className="mt-1 text-sm text-amber-900">Popraw pozycje oznaczone powyżej, aby złożyć zamówienie.</p>}
      {state && !state.ok && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
