import { PRODUCT_TYPES, type Product } from "./types.ts";

const MAX_INT = 2147483647;
const DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const CODE_RE = /^[A-Z0-9]{10}$/;

export class ProductValidationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Niepoprawne dane produktów:\n${issues.join("\n")}`);
    this.issues = issues;
    this.name = "ProductValidationError";
  }
}

function isSafeIntInRange(v: unknown, min: number): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= MAX_INT;
}

function isCleanText(v: unknown): v is string {
  return typeof v === "string" && v.isWellFormed() && !v.includes("\u0000");
}

function isRealDate(v: unknown): boolean {
  if (typeof v !== "string" || !DATE_RE.test(v) || v.startsWith("0000")) return false;
  const d = new Date(v);
  return !Number.isNaN(d.getTime()) && d.toISOString() === v;
}

function isLocalImage(v: unknown): boolean {
  return (
    isCleanText(v) &&
    /^\/[^\s?#\\]+$/.test(v) &&
    !v.startsWith("//") &&
    !v.split("/").includes("..")
  );
}

/** Zwraca listę błędów jednego rekordu (pusta = OK). */
export function getProductIssues(raw: unknown): string[] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return ["rekord nie jest obiektem"];
  }
  const p = raw as Record<string, unknown>;
  const issues: string[] = [];

  if (!isSafeIntInRange(p.id, 1)) issues.push("id: liczba całkowita 1..2147483647");
  if (typeof p.code !== "string" || !CODE_RE.test(p.code)) {
    issues.push("code: 10 znaków A-Z0-9");
  }
  if (!isCleanText(p.name) || p.name.trim() === "") {
    issues.push("name: niepusty poprawny tekst bez U+0000");
  }
  if (!PRODUCT_TYPES.includes(p.type as never)) issues.push("type: cpu|gpu|ram|disk");
  if (!isSafeIntInRange(p.price, 0)) issues.push("price: liczba całkowita 0..2147483647");
  if (!isSafeIntInRange(p.amount, 0)) issues.push("amount: liczba całkowita 0..2147483647");
  if (!isCleanText(p.description)) issues.push("description: poprawny tekst bez U+0000");
  if (!isRealDate(p.date)) issues.push("date: UTC YYYY-MM-DDTHH:mm:ss.sssZ, istniejąca data");
  if (!isLocalImage(p.image)) issues.push("image: lokalny URL zaczynający się od /");

  return issues;
}

/** Waliduje cały zbiór (w tym unikalność id i code). Rzuca ProductValidationError. */
export function validateProducts(data: unknown): Product[] {
  if (!Array.isArray(data)) throw new ProductValidationError(["dane nie są tablicą"]);

  const issues: string[] = [];
  const ids = new Set<unknown>();
  const codes = new Set<unknown>();

  data.forEach((raw, i) => {
    for (const issue of getProductIssues(raw)) issues.push(`[${i}] ${issue}`);
    const p = raw as Record<string, unknown> | null;
    if (p && typeof p === "object") {
      if (ids.has(p.id)) issues.push(`[${i}] id: duplikat ${String(p.id)}`);
      ids.add(p.id);
      if (codes.has(p.code)) issues.push(`[${i}] code: duplikat ${String(p.code)}`);
      codes.add(p.code);
    }
  });

  if (issues.length > 0) throw new ProductValidationError(issues);
  return data as Product[];
}
