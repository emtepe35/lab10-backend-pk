import { describe, expect, it } from "vitest";
import { createProductRepository } from "@/lib/products/json-repository";
import type { Product } from "@/lib/products/types";
import {
  NAME_SORT_EXPECTED_IDS,
  NAME_SORT_FIXTURE,
  UNICODE_EQUIVALENT_FIXTURE,
} from "./fixtures/name-sort";

function make(id: number, over: Partial<Product> = {}): Product {
  return {
    id,
    code: `CODE${String(id).padStart(6, "0")}`,
    name: `Produkt ${id}`,
    type: "cpu",
    price: 1000,
    amount: 1,
    description: "opis",
    date: "2026-01-01T00:00:00.000Z",
    image: "/images/products/cpu.webp",
    ...over,
  };
}

const repo = (items: Product[]) => createProductRepository(() => items);

describe("sortowanie name", () => {
  it("fixture nazw: kolejność wg bajtów UTF-8 klucza, remisy po id", async () => {
    const items = NAME_SORT_FIXTURE.map(([id, name]) => make(id, { name }));
    const r = await repo(items).getProducts({ sort: "name" });
    // alfa/ALFA/Alfa mają ten sam klucz -> 1,2,5; potem Beta, Zeta, Łącznik (bajty 0xC5...)
    expect(r.map((p) => p.id)).toEqual(NAME_SORT_EXPECTED_IDS);
    expect(r.find((p) => p.id === 2)!.name).toBe("ALFA"); // oryginalna nazwa zachowana
  });

  it("nie mutuje wejścia", async () => {
    const items = NAME_SORT_FIXTURE.map(([id, name]) => make(id, { name }));
    const copy = structuredClone(items);
    await repo(items).getProducts({ sort: "name" });
    expect(items).toEqual(copy);
  });

  it("równoważne zapisy Unicode mają ten sam klucz (remis po id)", async () => {
    const items = UNICODE_EQUIVALENT_FIXTURE.map(([id, name]) => make(id, { name }));
    const r = await repo(items).getProducts({ sort: "name" });
    expect(r.map((p) => p.id)).toEqual([7, 8]);
  });
});

describe("sortowanie newest", () => {
  it("rzeczywisty czas malejąco, remis po id rosnąco", async () => {
    const items = [
      make(3, { date: "2026-01-01T00:00:00.000Z" }),
      make(1, { date: "2026-01-01T00:00:00.000Z" }),
      make(2, { date: "2026-06-01T00:00:00.000Z" }),
      make(4, { date: "2025-01-01T00:00:00.000Z" }),
    ];
    const r = await repo(items).getProducts({ sort: "newest" });
    expect(r.map((p) => p.id)).toEqual([2, 1, 3, 4]);
  });
});

describe("filtry i odczyt", () => {
  const items = [
    make(1, { amount: 0, type: "gpu" }),
    make(2, { amount: 5, type: "cpu" }),
    make(3, { amount: 2, type: "gpu" }),
  ];

  it("dostępne / niedostępne", async () => {
    const r = repo(items);
    expect((await r.getProducts({ stock: "available" })).map((p) => p.id)).toEqual([2, 3]);
    expect((await r.getProducts({ stock: "unavailable" })).map((p) => p.id)).toEqual([1]);
  });

  it("kategoria", async () => {
    const r = await repo(items).getProducts({ type: "gpu" });
    expect(r.map((p) => p.id)).toEqual([1, 3]);
  });

  it("pusta lista to []", async () => {
    expect(await repo(items).getProducts({ type: "ram" })).toEqual([]);
    expect(await repo([]).getProducts({})).toEqual([]);
  });

  it("getProductById: produkt albo null", async () => {
    const r = repo(items);
    expect((await r.getProductById(2))?.id).toBe(2);
    expect(await r.getProductById(999)).toBeNull();
  });

  it("awaria źródła odrzuca Promise (nie null)", async () => {
    const bad = createProductRepository(() => {
      throw new Error("boom");
    });
    await expect(bad.getProducts({})).rejects.toThrow("boom");
    await expect(bad.getProductById(1)).rejects.toThrow("boom");
  });
});
