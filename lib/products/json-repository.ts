import "server-only";
import { compareNameKeys, nameSortKey } from "./sort-key.ts";
import type { Product, ProductCriteria, ProductRepository } from "./types.ts";
import { validateProducts } from "./validation.ts";

export function createProductRepository(source: () => unknown): ProductRepository {
  let cache: Product[] | null = null;

  async function load(): Promise<Product[]> {
    // opcjonalne sztuczne opóźnienie (eksperyment z loading.tsx)
    const delay = Number(process.env.PRODUCTS_DELAY_MS ?? 0);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    // walidacja przy pierwszym odczycie; błąd odrzuca Promise
    cache ??= validateProducts(source());
    return cache;
  }

  return {
    async getProducts({ type, stock, sort = "name" }: ProductCriteria) {
      const all = await load();
      // filter() tworzy nową tablicę, więc wejście nie jest mutowane
      const result = all.filter(
        (p) =>
          (type === undefined || p.type === type) &&
          (stock === undefined || (stock === "available" ? p.amount > 0 : p.amount === 0)),
      );

      if (sort === "newest") {
        return result.sort(
          (a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id - b.id,
        );
      }
      const keys = new Map(result.map((p) => [p.id, nameSortKey(p.name)]));
      return result.sort(
        (a, b) => compareNameKeys(keys.get(a.id)!, keys.get(b.id)!) || a.id - b.id,
      );
    },

    async getProductById(id: number) {
      const all = await load();
      return all.find((p) => p.id === id) ?? null;
    },
  };
}
