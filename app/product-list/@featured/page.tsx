import Link from "next/link";
import { connection } from "next/server";
import { formatPrice } from "@/lib/format";
import { productRepository } from "@/lib/products";

// 3 polecane: najnowsze dostępne produkty (sort newest, remisy po id) – wynik deterministyczny
export default async function Featured() {
  await connection(); // bez tego slot byłby prerenderowany w buildzie
  const featured = (await productRepository.getProducts({ stock: "available", sort: "newest" })).slice(0, 3);

  return (
    <aside aria-labelledby="featured-title" className="flex-[0_1_16rem] self-start rounded-lg border border-slate-300 bg-white p-3">
      <h2 id="featured-title" className="mb-2 text-base font-semibold">
        Polecane
      </h2>
      <ul className="space-y-2">
        {featured.map((p) => (
          <li key={p.id}>
            <Link href={`/product-list/${p.id}`}>{p.name}</Link>
            <div className="text-sm text-slate-600">{formatPrice(p.price)}</div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
