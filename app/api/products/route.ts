import { NextResponse, type NextRequest } from "next/server";
import { productRepository } from "@/lib/products";
import { PRODUCT_TYPES, type ProductSort, type ProductType } from "@/lib/products/types";

const SORTS = ["name", "newest"];

// GET /api/products?type=cpu&sort=newest
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = params.get("type");
  const sort = params.get("sort");

  if (type !== null && !PRODUCT_TYPES.includes(type as ProductType)) {
    return NextResponse.json(
      { error: `type musi być jednym z: ${PRODUCT_TYPES.join(", ")}` },
      { status: 400 },
    );
  }
  if (sort !== null && !SORTS.includes(sort)) {
    return NextResponse.json({ error: `sort musi być jednym z: ${SORTS.join(", ")}` }, { status: 400 });
  }

  const products = await productRepository.getProducts({
    type: (type as ProductType | null) ?? undefined,
    sort: (sort as ProductSort | null) ?? "name",
  });
  return NextResponse.json(products); // pusty wynik = []
}
