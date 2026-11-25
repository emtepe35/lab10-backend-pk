const pln = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });
const dateFmt = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});

/** grosze -> "1 234,50 zł" */
export function formatPrice(grosze: number): string {
  return pln.format(grosze / 100);
}

/** ISO UTC -> "1 października 2026, 10:00 (UTC)" */
export function formatDate(iso: string): string {
  return `${dateFmt.format(new Date(iso))} (UTC)`;
}
