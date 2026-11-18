const pln = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });

/** grosze -> "1 234,50 zł" */
export function formatPrice(grosze: number): string {
  return pln.format(grosze / 100);
}
