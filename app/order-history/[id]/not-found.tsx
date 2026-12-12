import Link from "next/link";

export default function OrderNotFound() {
  return (
    <>
      <h1>Nie znaleziono zamówienia</h1>
      <p className="notice">Takie zamówienie nie istnieje albo nie należy do Ciebie.</p>
      <p>
        <Link href="/order-history">Wróć do historii zamówień</Link>
      </p>
    </>
  );
}
