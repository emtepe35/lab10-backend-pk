import Modal from "@/components/Modal";
import { connection } from "next/server";
import ProductImage from "@/components/ProductImage";
import { productRepository } from "@/lib/products";
import { loadRouteProduct } from "@/lib/products/route-product";

// przechwycona (nawigacja klientowa) wersja /product-list/<id>/image
export default async function ImageModal({ params }: PageProps<"/product-list/[id]/image">) {
  await connection();
  const { id } = await params;
  const product = await loadRouteProduct(productRepository, id);
  return (
    <Modal title={product.name}>
      <ProductImage product={product} sizes="(max-width: 768px) 90vw, 700px" />
    </Modal>
  );
}
