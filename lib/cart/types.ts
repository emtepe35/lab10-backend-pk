import type { ProductType } from "../products/types.ts";

/** Kontrolowany rezultat operacji (błędy oczekiwane nie są wyjątkami). */
export type ErrorCode =
  | "unauthenticated" // brak lub nieważna sesja
  | "invalid" // błędne dane wejściowe
  | "not_found" // brak pozycji/produktu/zamówienia – także cudze ID (ta sama odpowiedź)
  | "unavailable" // produkt niedostępny (stan 0)
  | "limit" // limit 99 sztuk
  | "stock" // za mało sztuk w magazynie
  | "empty" // pusty koszyk przy checkoucie
  | "server_error"; // awaria (baza itp.) – bez szczegółów

export type Field = "productId" | "itemId" | "quantity" | "requestKey";

export type Failure = { ok: false; code: ErrorCode; message: string; field?: Field };
export type Result<T extends object = object> = ({ ok: true } & T) | Failure;

export interface CartLine {
  itemId: number;
  productId: number;
  name: string;
  image: string;
  type: ProductType;
  /** aktualna cena jednostkowa z bazy, grosze */
  unitPrice: number;
  quantity: number;
  /** unitPrice * quantity, grosze */
  lineTotal: number;
  /** aktualny stan magazynowy */
  stock: number;
  /** pozycja wymaga korekty po spadku stanu */
  problem: "unavailable" | "over_stock" | null;
}

export interface CartView {
  items: CartLine[];
  /** suma w groszach (liczona na serwerze) */
  total: number;
  hasProblems: boolean;
}
