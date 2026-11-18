import { describe, expect, it } from "vitest";
import products from "@/data/products.json";
import { generateProducts } from "@/data/generator";
import { validateProducts } from "@/lib/products/validation";

const ok = {
  id: 1,
  code: "ABCDE12345",
  name: "Procesor",
  type: "cpu",
  price: 100,
  amount: 0,
  description: "opis",
  date: "2026-10-01T10:00:00.000Z",
  image: "/images/products/cpu.webp",
};
const bad = (over: object) => () => validateProducts([{ ...ok, ...over }]);

describe("walidator", () => {
  it("przyjmuje poprawny rekord i data/products.json", () => {
    expect(validateProducts([ok])).toHaveLength(1);
    expect(validateProducts(products)).toHaveLength(100);
  });

  it("odrzuca duplikat id i code", () => {
    expect(() => validateProducts([ok, { ...ok, code: "ZZZZZ99999" }])).toThrow(/id: duplikat/);
    expect(() => validateProducts([ok, { ...ok, id: 2 }])).toThrow(/code: duplikat/);
  });

  it("odrzuca ujemną cenę i 2147483648", () => {
    expect(bad({ price: -1 })).toThrow(/price/);
    expect(bad({ price: 2147483648 })).toThrow(/price/);
    expect(bad({ amount: 2147483648 })).toThrow(/amount/);
    expect(bad({ id: 2147483648 })).toThrow(/id/);
    expect(bad({ price: 1.5 })).toThrow(/price/);
  });

  it("odrzuca niepoprawną datę", () => {
    expect(bad({ date: "2026-02-30T10:00:00.000Z" })).toThrow(/date/);
    expect(bad({ date: "2026-10-01" })).toThrow(/date/);
    expect(bad({ date: "2026-10-01T10:00:00Z" })).toThrow(/date/);
    expect(bad({ date: "0000-01-01T00:00:00.000Z" })).toThrow(/date/);
  });

  it("odrzuca złe teksty, kod, typ, obraz", () => {
    expect(bad({ name: "   " })).toThrow(/name/);
    expect(bad({ name: "a\u0000b" })).toThrow(/name/);
    expect(bad({ name: "\ud800" })).toThrow(/name/);
    expect(bad({ code: "abcde12345" })).toThrow(/code/);
    expect(bad({ type: "psu" })).toThrow(/type/);
    expect(bad({ image: "https://x.pl/a.webp" })).toThrow(/image/);
  });
});

describe("generator", () => {
  it("jest deterministyczny i spełnia wymagania danych", () => {
    const a = generateProducts(2026);
    expect(generateProducts(2026)).toEqual(a);
    expect(generateProducts(1)).not.toEqual(a);
    expect(new Set(a.map((p) => p.type)).size).toBe(4);
    expect(a.some((p) => p.amount === 0)).toBe(true);
    const names = a.map((p) => p.name);
    expect(new Set(names).size).toBeLessThan(names.length); // duplikaty nazw
    expect(a.some((p) => /[ąćęłńóśźż]/i.test(p.name))).toBe(true);
  });
});
