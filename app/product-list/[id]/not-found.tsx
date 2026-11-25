import Link from "next/link";

export default function ProductNotFound() {
  return (
    <>
      <h1>Nie znaleziono produktu</h1>
      <p>Produkt o podanym identyfikatorze nie istnieje.</p>
      <p>
        <Link href="/product-list" className="button">
          Wróć do katalogu
        </Link>
      </p>
    </>
  );
}
