import Image from "next/image";
import { TYPE_LABELS } from "@/lib/products/labels";
import type { Product } from "@/lib/products/types";

// kontener z position: relative + proporcje, bo Image używa fill; sizes ogranicza pobierany rozmiar
export default function ProductImage({
  product,
  sizes,
  className = "",
}: {
  product: Product;
  sizes: string;
  className?: string;
}) {
  return (
    <div className={`relative aspect-[4/3] overflow-hidden rounded-md bg-slate-200 ${className}`}>
      <Image
        src={product.image}
        alt={`${product.name} – ${TYPE_LABELS[product.type]}, ilustracja poglądowa`}
        fill
        sizes={sizes}
        className="object-cover"
      />
    </div>
  );
}
