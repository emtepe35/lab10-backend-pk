import { notFound } from "next/navigation";
import { parseProductId } from "./route-params.ts";
import type { Product, ProductRepository } from "./types.ts";

/**
 * Produkt dla trasy z id w URL. Zły format i brak produktu => notFound().
 * Awaria repozytorium NIE jest łapana – Promise odrzuca się dalej (error boundary).
 */
export async function loadRouteProduct(repo: ProductRepository, rawId: string): Promise<Product> {
  const id = parseProductId(rawId);
  if (id === null) notFound();
  const product = await repo.getProductById(id);
  if (product === null) notFound();
  return product;
}
