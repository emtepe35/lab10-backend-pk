import { describe, expect, it } from "vitest";
import { parseId, parseQuantity, parseRequestKey } from "@/lib/cart/validation";
import { safeReturnPath } from "@/lib/return-path";

describe("parseId (productId z zakresu Lab 06, CartItem.id)", () => {
  it.each([
    ["1", 1],
    ["42", 42],
    ["2147483647", 2147483647],
    [7, 7],
  ])("przyjmuje %j", (raw, expected) => expect(parseId(raw)).toBe(expected));

  it.each(["0", "-1", "01", "1.5", "1e3", " 1", "abc", "", "2147483648", "99999999999999999999", null, undefined, 0, -3, 1.5, NaN, Infinity, 2 ** 53, {}, ["1"]])(
    "odrzuca %j",
    (raw) => expect(parseId(raw)).toBeNull(),
  );
});

describe("parseQuantity (1..99, liczba całkowita)", () => {
  it.each([
    ["1", 1],
    ["99", 99],
    [" 5 ", 5],
    [3, 3],
  ])("przyjmuje %j", (raw, expected) => expect(parseQuantity(raw)).toEqual({ ok: true, value: expected }));

  it.each([
    ["0", "co najmniej 1"],
    [0, "co najmniej 1"],
    ["-2", "co najmniej 1"],
    ["1.5", "całkowitą"],
    ["2,5", "całkowitą"],
    [1.5, "całkowitą"],
    ["100", "Maksymalnie 99"],
    [100, "Maksymalnie 99"],
    ["abc", "liczbę całkowitą"],
    ["", "liczbę całkowitą"],
    ["1e2", "liczbę całkowitą"],
    [null, "liczbę całkowitą"],
    [Infinity, "liczbę całkowitą"],
  ])("odrzuca %j", (raw, msg) => {
    const r = parseQuantity(raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain(msg);
  });
});

describe("parseRequestKey", () => {
  it("przyjmuje UUID (bez względu na wielkość liter)", () => {
    expect(parseRequestKey("3F2504E0-4F89-41D3-9A0C-0305E82C3301")).toBe("3f2504e0-4f89-41d3-9a0c-0305e82c3301");
  });
  it.each(["", "abc", "3f2504e0-4f89-41d3-9a0c-0305e82c330", 123, null])("odrzuca %j", (raw) => {
    expect(parseRequestKey(raw)).toBeNull();
  });
});

describe("safeReturnPath (powrót po logowaniu)", () => {
  it.each(["/", "/basket", "/order-history", "/order-history/12", "/product-list/5", "/catalog/cpu", "/about"])("znana ścieżka %s", (p) => {
    expect(safeReturnPath(p)).toBe(p);
  });
  it.each(["https://evil.example", "//evil.example", "/basket?x=1", "/\\evil", "javascript:alert(1)", "/admin", "", null])(
    "nieznana/zewnętrzna %j -> /basket",
    (p) => expect(safeReturnPath(p)).toBe("/basket"),
  );
});
