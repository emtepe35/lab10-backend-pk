export function nameSortKey(name: string): string {
  return name.normalize("NFC").toLowerCase().normalize("NFC");
}

/** Porównanie bajtów UTF-8 klucza nazwy (niezależne od collation). */
export function compareNameKeys(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}
