import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import ProductImage from "@/components/ProductImage";
import { productRepository } from "@/lib/products";
import { loadRouteProduct } from "@/lib/products/route-product";

export async function generateMetadata({ params }: PageProps<"/product-list/[id]/image">): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const product = await loadRouteProduct(productRepository, id);
  return { title: `Obraz: ${product.name}` };
}

// pełna strona (bezpośrednie wejście / odświeżenie); przy nawigacji klientowej zastępuje ją modal
export default async function ImagePage({ params }: PageProps<"/product-list/[id]/image">) {
  await connection();
  const { id } = await params;
  const product = await loadRouteProduct(productRepository, id);
  return (
    <>
      <h1>{product.name}</h1>
      <ProductImage product={product} sizes="(max-width: 768px) 100vw, 700px" className="max-w-3xl" />
      <p className="mt-3">
        <Link href={`/product-list/${product.id}`}>Wróć do produktu</Link>
      </p>
    </>
  );
}
