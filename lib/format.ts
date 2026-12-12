const pln = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });
const dateFmt = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});

/** grosze -> "1 234,50 zł"; bigint (sumy zamówień) formatowany dokładnie jako tekst dziesiętny */
export function formatPrice(grosze: number | bigint): string {
  if (typeof grosze === "number") return pln.format(grosze / 100);
  const abs = grosze < 0n ? -grosze : grosze;
  const decimal = `${grosze < 0n ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
  return pln.format(decimal as Intl.StringNumericLiteral);
}

/** ISO UTC -> "1 października 2026, 10:00 (UTC)" */
export function formatDate(iso: string): string {
  return `${dateFmt.format(new Date(iso))} (UTC)`;
}
