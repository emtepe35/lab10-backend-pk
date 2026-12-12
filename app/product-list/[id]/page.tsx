import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import AddToCartButton from "@/components/cart/AddToCartButton";
import ProductImage from "@/components/ProductImage";
import StockLabel from "@/components/StockLabel";
import { formatDate, formatPrice } from "@/lib/format";
import { productRepository } from "@/lib/products";
import { TYPE_LABELS } from "@/lib/products/labels";
import { loadRouteProduct } from "@/lib/products/route-product";

export async function generateMetadata({ params }: PageProps<"/product-list/[id]">): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const product = await loadRouteProduct(productRepository, id);
  return { title: product.name, description: product.description };
}

export default async function ProductPage({ params }: PageProps<"/product-list/[id]">) {
  await connection();
  const { id } = await params;
  const product = await loadRouteProduct(productRepository, id);

  return (
    <article className="grid gap-6 md:grid-cols-2">
      <div>
        <Link
          href={`/product-list/${product.id}/image`}
          aria-label={`Powiększ obraz: ${product.name}`}
          className="block"
        >
          <ProductImage product={product} sizes="(max-width: 768px) 100vw, 400px" />
        </Link>
        <p className="mt-1 text-sm text-slate-600">Kliknij obraz, aby powiększyć.</p>
      </div>
      <div>
        <h1>{product.name}</h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="font-semibold">Kod</dt>
          <dd>{product.code}</dd>
          <dt className="font-semibold">Kategoria</dt>
          <dd>{TYPE_LABELS[product.type]}</dd>
          <dt className="font-semibold">Cena</dt>
          <dd className="font-bold">{formatPrice(product.price)}</dd>
          <dt className="font-semibold">Stan magazynowy</dt>
          <dd>
            <StockLabel amount={product.amount} />
          </dd>
          <dt className="font-semibold">Data</dt>
          <dd>
            <time dateTime={product.date}>{formatDate(product.date)}</time>
          </dd>
        </dl>
        <AddToCartButton productId={product.id} available={product.amount > 0} />
        <h2 className="mt-4 mb-1 text-lg font-semibold">Opis</h2>
        <p>{product.description}</p>
        <p>
          <Link href="/product-list">Wróć do katalogu</Link>
        </p>
      </div>
    </article>
  );
}
