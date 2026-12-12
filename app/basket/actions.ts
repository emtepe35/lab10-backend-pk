"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addProductForUser, removeItemForUser, setQuantityForUser } from "@/lib/cart/repository";
import type { Failure } from "@/lib/cart/types";
import { getPrisma } from "@/lib/db";
import { checkoutForUser } from "@/lib/orders/checkout";
import { getCurrentUserId } from "@/lib/session";

// Mutacje koszyka wywoływane z przeglądarki. "use server" robi z nich publiczne endpointy POST –
// to NIE jest autoryzacja: każda akcja sama ustala właściciela z sesji i nie przyjmuje jego ID.
// Z FormData czytane są tylko nazwane pola (zamknięty kontrakt), nic nie trafia do ORM w całości.
// Ochrona CSRF: Next.js przyjmuje Server Action tylko z nagłówkiem Origin zgodnym z Host,
// a cookie sesji Better Auth ma SameSite=Lax.

export type ActionState = { ok: true; message: string } | Failure | null;

const UNAUTHENTICATED: Failure = { ok: false, code: "unauthenticated", message: "Zaloguj się, aby zmieniać koszyk." };
const SERVER_ERROR: Failure = { ok: false, code: "server_error", message: "Nie udało się zapisać zmian. Spróbuj ponownie za chwilę." };

/** Wspólny szkielet: sesja -> operacja -> odświeżenie widoków. Awaria = kontrolowany błąd bez szczegółów. */
async function mutate(name: string, op: (userId: string) => Promise<ActionState>): Promise<ActionState> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return UNAUTHENTICATED; // brak/nieważna/wygasła sesja – bez dotykania danych
    const result = await op(userId);
    if (result?.ok) revalidatePath("/basket");
    return result;
  } catch (e) {
    console.error(`[${name}]`, e);
    return SERVER_ERROR;
  }
}

export async function addProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return mutate("addProduct", async (userId) => {
    const r = await addProductForUser(getPrisma(), userId, formData.get("productId"));
    return r.ok ? { ok: true, message: `Dodano do koszyka (w koszyku: ${r.quantity} szt.).` } : r;
  });
}

export async function setQuantityAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return mutate("setQuantity", async (userId) => {
    const r = await setQuantityForUser(getPrisma(), userId, formData.get("itemId"), formData.get("quantity"));
    return r.ok ? { ok: true, message: "Zmieniono ilość." } : r;
  });
}

export async function removeItemAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return mutate("removeItem", async (userId) => {
    const r = await removeItemForUser(getPrisma(), userId, formData.get("itemId"));
    return r.ok ? { ok: true, message: "Usunięto pozycję." } : r;
  });
}

/** Rozszerzenie: checkout. Po sukcesie redirect – poza try/catch, bo redirect() sygnalizuje przekierowanie wyjątkiem. */
export async function checkoutAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let orderId: number;
  try {
    const userId = await getCurrentUserId();
    if (!userId) return UNAUTHENTICATED;
    const r = await checkoutForUser(getPrisma(), userId, formData.get("requestKey"));
    if (!r.ok) {
      revalidatePath("/basket"); // np. spadek stanu – pokaż aktualne dane
      return r;
    }
    orderId = r.orderId;
  } catch (e) {
    console.error("[checkout]", e);
    return SERVER_ERROR;
  }
  revalidatePath("/basket");
  revalidatePath("/order-history");
  revalidatePath("/product-list", "layout"); // stany magazynowe się zmieniły
  redirect(`/order-history/${orderId}`);
}
