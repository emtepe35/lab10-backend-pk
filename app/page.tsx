import Link from "next/link";

export default function HomePage() {
  return (
    <>
      <h1>Sklep komputerowy</h1>
      <p>
        Projekt sklepu z podzespołami komputerowymi (procesory, karty graficzne, pamięci RAM,
        dyski) tworzony na zajęciach z programowania BackEnd w Next.js.
      </p>
      <p>Autor: Mateusz Tupta</p>
      <p>
        <Link href="/product-list" className="button">
          Zobacz produkty
        </Link>
      </p>
    </>
  );
}
