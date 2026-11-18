import type { Metadata } from "next";

export const metadata: Metadata = { title: "O sklepie" };

export default function AboutPage() {
  return (
    <>
      <h1>O sklepie</h1>
      <p>
        Sklep komputerowy to projekt rozwijany na kolejnych laboratoriach: Next.js (App Router),
        TypeScript i dane z pliku JSON (w Lab 08 zostaną zastąpione bazą PostgreSQL).
      </p>
      <p>Obecnie dostępny jest tylko katalog produktów – koszyk i historia są w planach.</p>
    </>
  );
}
