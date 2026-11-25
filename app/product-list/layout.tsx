import Link from "next/link";
import styles from "./product-list.module.css";

// element wspólny dla sekcji katalogu (przyda się przy szczegółach produktu w Lab 07)
export default function ProductListLayout({ children }: LayoutProps<"/product-list">) {
  return (
    <section>
      <nav aria-label="Katalog" className={styles.subnav}>
        <Link href="/product-list">Wszystkie produkty</Link>
      </nav>
      {children}
    </section>
  );
}
