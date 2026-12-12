"use client";

import { useActionState, useId } from "react";
import { setQuantityAction, type ActionState } from "@/app/basket/actions";

/** Zmiana ilości; noValidate – zakres sprawdza serwer, a komunikat jest powiązany z polem (aria-describedby). */
export default function QuantityForm({ itemId, quantity, label }: { itemId: number; quantity: number; label: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setQuantityAction, null);
  const inputId = useId();
  const errorId = useId();
  const error = state && !state.ok ? state : null;

  return (
    <form action={action} noValidate className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="itemId" value={itemId} />
      <div>
        <label htmlFor={inputId} className="block text-sm">
          Ilość <span className="sr-only">– {label}</span>
        </label>
        <input
          id={inputId}
          name="quantity"
          type="number"
          inputMode="numeric"
          min={1}
          max={99}
          step={1}
          defaultValue={quantity}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="w-20 rounded-md border border-slate-400 bg-white px-2 py-1"
        />
      </div>
      <button type="submit" className="rounded-md border border-slate-400 bg-white px-3 py-1" disabled={pending} aria-busy={pending}>
        {pending ? "Zapisywanie…" : "Zmień"}
      </button>
      {error && (
        <p id={errorId} role="alert" className="mb-0 w-full text-sm text-red-700">
          {error.message}
        </p>
      )}
    </form>
  );
}
