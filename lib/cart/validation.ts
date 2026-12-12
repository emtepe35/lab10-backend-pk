import { MAX_ID } from "../products/route-params.ts";

// Walidacja danych z przeglądarki (FormData daje string; bezpośrednie wywołanie akcji może podać cokolwiek).

export const MAX_QUANTITY = 99;

/**
 * ID liczbowe (productId z zakresu Lab 06, CartItem.id i Order.id to też INTEGER): 1..2147483647.
 * Przyjmuje string z cyframi bez znaku i zer wiodących albo liczbę; inaczej null.
 */
export function parseId(raw: unknown): number | null {
  let n: number;
  if (typeof raw === "number") n = raw;
  else if (typeof raw === "string" && /^[1-9]\d*$/.test(raw)) n = Number(raw);
  else return null;
  return Number.isSafeInteger(n) && n >= 1 && n <= MAX_ID ? n : null;
}

export type QuantityCheck = { ok: true; value: number } | { ok: false; message: string };

/** Ilość w koszyku: liczba całkowita 1..99. Zero jest błędem (usuwanie to osobna operacja). */
export function parseQuantity(raw: unknown): QuantityCheck {
  let n: number;
  if (typeof raw === "number") n = raw;
  else if (typeof raw === "string" && /^\s*-?\d+([.,]\d+)?\s*$/.test(raw)) n = Number(raw.trim().replace(",", "."));
  else return { ok: false, message: "Podaj ilość jako liczbę całkowitą." };

  if (!Number.isFinite(n)) return { ok: false, message: "Podaj ilość jako liczbę całkowitą." };
  if (!Number.isSafeInteger(n)) return { ok: false, message: "Ilość musi być liczbą całkowitą (bez części ułamkowej)." };
  if (n < 1) return { ok: false, message: "Ilość musi wynosić co najmniej 1. Aby usunąć pozycję, użyj „Usuń”." };
  if (n > MAX_QUANTITY) return { ok: false, message: `Maksymalnie ${MAX_QUANTITY} sztuk jednego produktu.` };
  return { ok: true, value: n };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Klucz żądania checkoutu (UUID generowany przy renderowaniu koszyka). */
export function parseRequestKey(raw: unknown): string | null {
  return typeof raw === "string" && UUID.test(raw) ? raw.toLowerCase() : null;
}
