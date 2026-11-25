import { PRODUCT_TYPES, type ProductCriteria, type ProductSort, type ProductStock, type ProductType } from "./types.ts";

export const MAX_ID = 2147483647;

/** Id z URL: cyfry dziesiętne, bez znaku i zer wiodących, 1..2147483647. Inaczej null. */
export function parseProductId(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n <= MAX_ID ? n : null;
}

export const TYPE_OPTIONS = ["all", ...PRODUCT_TYPES] as const;
export const STOCK_OPTIONS = ["all", "available", "unavailable"] as const;
export const SORT_OPTIONS = ["name", "newest"] as const;

export interface CatalogState {
  type: (typeof TYPE_OPTIONS)[number];
  stock: (typeof STOCK_OPTIONS)[number];
  sort: (typeof SORT_OPTIONS)[number];
}

export const DEFAULT_STATE: CatalogState = { type: "all", stock: "all", sort: "name" };

export type RawSearchParams = Record<string, string | string[] | undefined>;

export interface ParsedCatalogParams {
  state: CatalogState;
  criteria: ProductCriteria;
  issues: string[];
}

const LABELS = { type: "kategorii", stock: "dostępności", sort: "sortowania" };

function pick<K extends keyof CatalogState>(
  raw: RawSearchParams,
  key: K,
  allowed: readonly CatalogState[K][],
  issues: string[],
): CatalogState[K] {
  const value = raw[key];
  if (value === undefined) return DEFAULT_STATE[key]; // brak = domyślna, bez komunikatu
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
    return value as CatalogState[K];
  }
  // pusta, nieznana albo powtórzona wartość
  issues.push(`Pominięto błędne ustawienie filtra ${LABELS[key]} (${key}) – użyto wartości domyślnej.`);
  return DEFAULT_STATE[key];
}

/** Interpretacja searchParams strony; nieznane nazwy parametrów są ignorowane. */
export function parseCatalogParams(raw: RawSearchParams): ParsedCatalogParams {
  const issues: string[] = [];
  const state: CatalogState = {
    type: pick(raw, "type", TYPE_OPTIONS, issues),
    stock: pick(raw, "stock", STOCK_OPTIONS, issues),
    sort: pick(raw, "sort", SORT_OPTIONS, issues),
  };
  const criteria: ProductCriteria = {
    type: state.type === "all" ? undefined : (state.type as ProductType),
    stock: state.stock === "all" ? undefined : (state.stock as ProductStock),
    sort: state.sort as ProductSort,
  };
  return { state, criteria, issues };
}
