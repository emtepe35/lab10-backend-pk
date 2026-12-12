import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/**
 * Sesja bieżącego żądania, sprawdzona przez Better Auth w bazie (cookieCache wyłączone).
 * Wywoływać podczas obsługi żądania, nigdy przy inicjalizacji modułu.
 */
export async function getCurrentSession() {
  return auth.api.getSession({
    headers: await headers(),
  });
}

/**
 * JEDYNE miejsce, które ustala właściciela danych: session.user.id z sesji zweryfikowanej na serwerze.
 * Sam cookie ani stan klienta nie wystarczą; żadna operacja z przeglądarki nie przyjmuje ID właściciela.
 */
export async function getCurrentUserId(): Promise<string | null> {
  const session = await getCurrentSession();
  return session?.user.id ?? null;
}

/** Tylko pola potrzebne nawigacji (bez tokenu sesji, kont OAuth i całego rekordu auth). */
export async function getCurrentUserView(): Promise<{ name: string } | null> {
  const session = await getCurrentSession();
  return session ? { name: session.user.name || session.user.email } : null;
}
