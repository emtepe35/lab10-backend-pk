// Powrót po logowaniu tylko do znanych ścieżek aplikacji (bez zewnętrznych URL, "//host", schematów).
const KNOWN = /^\/(?:basket|order-history(?:\/[1-9]\d{0,9})?|product-list(?:\/[1-9]\d{0,9})?|catalog(?:\/[a-z]+)?|about)?$/;

export const DEFAULT_RETURN_PATH = "/basket";

export function safeReturnPath(raw: unknown): string {
  return typeof raw === "string" && KNOWN.test(raw) ? raw : DEFAULT_RETURN_PATH;
}
