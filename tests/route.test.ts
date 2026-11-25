import { describe, expect, it } from "vitest";
import { createProductRepository } from "@/lib/products/json-repository";
import { parseCatalogParams, parseProductId } from "@/lib/products/route-params";
import { loadRouteProduct } from "@/lib/products/route-product";
import type { Product, ProductRepository } from "@/lib/products/types";

describe("parseProductId", () => {
  it("przyjmuje poprawne id", () => {
    expect(parseProductId("1")).toBe(1);
    expect(parseProductId("42")).toBe(42);
    expect(parseProductId("2147483647")).toBe(2147483647);
  });

  it.each(["abc", "12abc", "0", "-1", "+1", "01", "", " 1", "1.5", "1e3", "2147483648", "99999999999999999999"])(
    "odrzuca %j",
    (raw) => {
      expect(parseProductId(raw)).toBeNull();
    },
  );
});

describe("parseCatalogParams", () => {
  it("poprawna kombinacja", () => {
    const r = parseCatalogParams({ type: "gpu", stock: "available", sort: "newest" });
    expect(r.state).toEqual({ type: "gpu", stock: "available", sort: "newest" });
    expect(r.criteria).toEqual({ type: "gpu", stock: "available", sort: "newest" });
    expect(r.issues).toEqual([]);
  });

  it("brak wartości = domyślne, bez komunikatu", () => {
    const r = parseCatalogParams({});
    expect(r.state).toEqual({ type: "all", stock: "all", sort: "name" });
    expect(r.criteria).toEqual({ type: undefined, stock: undefined, sort: "name" });
    expect(r.issues).toEqual([]);
  });

  it("all oznacza brak filtra", () => {
    const r = parseCatalogParams({ type: "all", stock: "all" });
    expect(r.criteria.type).toBeUndefined();
    expect(r.criteria.stock).toBeUndefined();
    expect(r.issues).toEqual([]);
  });

  it("nieznana wartość -> domyślna + komunikat, reszta zachowana", () => {
    const r = parseCatalogParams({ type: "psu", stock: "unavailable" });
    expect(r.state).toEqual({ type: "all", stock: "unavailable", sort: "name" });
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]).toContain("type");
  });

  it("pusty tekst -> domyślna + komunikat", () => {
    const r = parseCatalogParams({ sort: "" });
    expect(r.state.sort).toBe("name");
    expect(r.issues).toHaveLength(1);
  });

  it("powtórzony klucz -> domyślna + komunikat (przykład z instrukcji)", () => {
    const r = parseCatalogParams({ type: ["gpu", "cpu"], sort: "newest" });
    expect(r.state).toEqual({ type: "all", stock: "all", sort: "newest" });
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]).toContain("kategorii");
  });

  it("nieznane nazwy parametrów są ignorowane", () => {
    const r = parseCatalogParams({ foo: "bar", page: ["1", "2"] });
    expect(r.state).toEqual({ type: "all", stock: "all", sort: "name" });
    expect(r.issues).toEqual([]);
  });

  it("nie mutuje wejścia", () => {
    const raw = { type: ["gpu", "cpu"], sort: "newest" };
    const copy = structuredClone(raw);
    parseCatalogParams(raw);
    expect(raw).toEqual(copy);
  });
});

function product(id: number, over: Partial<Product> = {}): Product {
  return {
    id,
    code: `CODE${String(id).padStart(6, "0")}`,
    name: `Produkt ${id}`,
    type: "cpu",
    price: 1000,
    amount: 0, // stan zero nadal jest istniejącym produktem
    description: "opis",
    date: "2026-01-01T00:00:00.000Z",
    image: "/images/products/cpu.webp",
    ...over,
  };
}

const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

describe("loadRouteProduct", () => {
  const repo = createProductRepository(() => [product(1), product(2, { amount: 5 })]);

  it("zwraca produkt, także ze stanem zero", async () => {
    expect((await loadRouteProduct(repo, "1")).amount).toBe(0);
    expect((await loadRouteProduct(repo, "2")).amount).toBe(5);
  });

  it("zły format i nieznane id => notFound", async () => {
    for (const raw of ["abc", "12abc", "0", "-1", "01", "2147483648", "999"]) {
      await expect(loadRouteProduct(repo, raw)).rejects.toMatchObject(NOT_FOUND);
    }
  });

  it("zły format nie odpytuje repozytorium", async () => {
    let calls = 0;
    const spy: ProductRepository = {
      getProducts: async () => [],
      getProductById: async () => {
        calls++;
        return null;
      },
    };
    await expect(loadRouteProduct(spy, "12abc")).rejects.toMatchObject(NOT_FOUND);
    expect(calls).toBe(0);
  });

  it("awaria repozytorium pozostaje awarią (nie notFound, nie null)", async () => {
    const failing: ProductRepository = {
      getProducts: async () => [],
      getProductById: async () => {
        throw new Error("boom");
      },
    };
    const err = await loadRouteProduct(failing, "1").catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe("boom");
    expect(err.digest).toBeUndefined();
  });
});
