"use client";

import { useActionState } from "react";
import { removeItemAction, type ActionState } from "@/app/basket/actions";

export default function RemoveItemButton({ itemId, label }: { itemId: number; label: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(removeItemAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="itemId" value={itemId} />
      <button
        type="submit"
        className="rounded-md border border-red-300 bg-white px-3 py-1 text-red-800"
        disabled={pending}
        aria-busy={pending}
        aria-label={`Usuń: ${label}`}
      >
        {pending ? "Usuwanie…" : "Usuń"}
      </button>
      {state && !state.ok && (
        <p role="alert" className="mb-0 text-sm text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
