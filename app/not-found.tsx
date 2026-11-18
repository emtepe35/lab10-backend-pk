import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>Nie znaleziono strony</h1>
      <p>Strona, której szukasz, nie istnieje.</p>
      <p>
        <Link href="/" className="button">
          Wróć na stronę główną
        </Link>
      </p>
    </>
  );
}
