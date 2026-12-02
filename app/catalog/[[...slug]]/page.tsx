import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import StockLabel from "@/components/StockLabel";
import { formatPrice } from "@/lib/format";
import { productRepository } from "@/lib/products";
import { TYPE_LABELS } from "@/lib/products/labels";
import { parseProductId } from "@/lib/products/route-params";
import { PRODUCT_TYPES, type ProductType } from "@/lib/products/types";

export const metadata: Metadata = { title: "Kategorie" };

// [[...slug]] (opcjonalny catch-all) obsługuje: /catalog, /catalog/<kategoria>, /catalog/<kategoria>/<id>.
// slug to TABLICA segmentów ścieżki; dla samego /catalog parametru slug brak (undefined).
export default async function CatalogPage({ params }: PageProps<"/catalog/[[...slug]]">) {
  await connection();
  const { slug = [] } = await params;

  if (slug.length > 2) notFound();
  const [category, rawId] = slug;

  if (category === undefined) {
    return (
      <>
        <h1>Kategorie</h1>
        <ul className="space-y-1">
          {PRODUCT_TYPES.map((t) => (
            <li key={t}>
              <Link href={`/catalog/${t}`}>{TYPE_LABELS[t]}</Link>
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (!PRODUCT_TYPES.includes(category as ProductType)) notFound();
  const type = category as ProductType;

  if (rawId === undefined) {
    const products = await productRepository.getProducts({ type, sort: "name" });
    return (
      <>
        <h1>{TYPE_LABELS[type]}</h1>
        <p>
          <Link href="/catalog">← Kategorie</Link>
        </p>
        {products.length === 0 ? (
          <p className="notice">Brak produktów w tej kategorii.</p>
        ) : (
          <ul className="space-y-1">
            {products.map((p) => (
              <li key={p.id}>
                <Link href={`/catalog/${type}/${p.id}`}>{p.name}</Link>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  const id = parseProductId(rawId);
  if (id === null) notFound();
  const product = await productRepository.getProductById(id);
  // produkt musi istnieć i należeć do kategorii z URL
  if (product === null || product.type !== type) notFound();

  return (
    <>
      <h1>{product.name}</h1>
      <p>
        <Link href={`/catalog/${type}`}>← {TYPE_LABELS[type]}</Link>
      </p>
      <p>
        {TYPE_LABELS[product.type]}, {formatPrice(product.price)}, <StockLabel amount={product.amount} />
      </p>
      <p>
        <Link href={`/product-list/${product.id}`}>Pełne szczegóły produktu</Link>
      </p>
    </>
  );
}
