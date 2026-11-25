import type { Metadata } from "next";
import Link from "next/link";
import ProductImage from "@/components/ProductImage";
import StockLabel from "@/components/StockLabel";
import { formatDate, formatPrice } from "@/lib/format";
import { productRepository } from "@/lib/products";
import { TYPE_LABELS } from "@/lib/products/labels";
import { loadRouteProduct } from "@/lib/products/route-product";

// Prerenderowanie tylko 10 pierwszych id (rozszerzenie). Pozostałe id (dynamicParams = true,
// wartość domyślna) są renderowane przy żądaniu; błędny/nieistniejący id kończy się notFound().
export async function generateStaticParams() {
  const all = await productRepository.getProducts({});
  return all
    .map((p) => p.id)
    .sort((a, b) => a - b)
    .slice(0, 10)
    .map((id) => ({ id: String(id) }));
}

export async function generateMetadata({ params }: PageProps<"/product-list/[id]">): Promise<Metadata> {
  const { id } = await params;
  const product = await loadRouteProduct(productRepository, id);
  return { title: product.name, description: product.description };
}

export default async function ProductPage({ params }: PageProps<"/product-list/[id]">) {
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
        <h2 className="mt-4 mb-1 text-lg font-semibold">Opis</h2>
        <p>{product.description}</p>
        <p>
          <Link href="/product-list">Wróć do katalogu</Link>
        </p>
      </div>
    </article>
  );
}
