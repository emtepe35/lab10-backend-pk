import type { Metadata } from "next";
import Image from "next/image";
import { formatPrice } from "@/lib/format";
import { productRepository } from "@/lib/products";
import styles from "./product-list.module.css";

export const metadata: Metadata = { title: "Produkty" };

const TYPE_LABELS = { cpu: "Procesor", gpu: "Karta graficzna", ram: "Pamięć RAM", disk: "Dysk" };

export default async function ProductListPage() {
  const products = await productRepository.getProducts({ sort: "name" });

  return (
    <>
      <h1>Katalog produktów</h1>
      {products.length === 0 ? (
        <p className="notice">Brak produktów w katalogu.</p>
      ) : (
        <>
          <p>Liczba produktów: {products.length}, sortowanie: nazwa rosnąco.</p>
          <ul className={styles.grid}>
            {products.map((p) => (
              <li key={p.id} className={styles.card}>
                <div className={styles.image}>
                  <Image
                    src={p.image}
                    alt={`${TYPE_LABELS[p.type]} – ilustracja poglądowa`}
                    fill
                    sizes="(max-width: 600px) 100vw, 200px"
                  />
                </div>
                <h2>{p.name}</h2>
                <p>Kategoria: {TYPE_LABELS[p.type]}</p>
                <p className={styles.price}>{formatPrice(p.price)}</p>
                <p className={p.amount > 0 ? styles.ok : styles.out}>
                  {p.amount > 0 ? `Dostępny (${p.amount} szt.)` : "Niedostępny"}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
