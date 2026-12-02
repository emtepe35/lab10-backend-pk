import "server-only";
import type { Prisma, PrismaClient } from "@/lib/generated/prisma/client";
import { MAX_ID } from "./route-params.ts";
import { PRODUCT_TYPES, type Product, type ProductCriteria, type ProductRepository, type ProductType } from "./types.ts";

const include = { category: { select: { code: true } } } satisfies Prisma.ProductInclude;
type Row = Prisma.ProductGetPayload<{ include: typeof include }>;

// model bazy -> model domenowy (kategoria jako type, grosze, data ISO); nameSortKey zostaje w repozytorium
function toProduct(r: Row): Product {
  if (!PRODUCT_TYPES.includes(r.category.code as ProductType)) {
    throw new Error(`Nieznana kategoria w bazie: ${r.category.code}`);
  }
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    type: r.category.code as ProductType,
    price: r.price,
    amount: r.amount,
    description: r.description,
    date: r.date.toISOString(),
    image: r.image,
  };
}

/** Repozytorium na Prisma; klient podawany leniwie (współdzielony w aplikacji, własny w skryptach/testach). */
export function createPrismaProductRepository(getClient: () => PrismaClient): ProductRepository {
  return {
    async getProducts({ type, stock, sort = "name" }: ProductCriteria) {
      const where: Prisma.ProductWhereInput = {};
      if (type !== undefined) where.category = { code: type };
      if (stock === "available") where.amount = { gt: 0 };
      if (stock === "unavailable") where.amount = 0;

      const orderBy: Prisma.ProductOrderByWithRelationInput[] =
        sort === "newest"
          ? [{ date: "desc" }, { id: "asc" }]
          : [{ nameSortKey: "asc" }, { id: "asc" }];

      const rows = await getClient().product.findMany({ where, orderBy, include });
      return rows.map(toProduct);
    },

    async getProductById(id: number) {
      // id spoza zakresu odrzucone przed zapytaniem (bez błędu ORM)
      if (!Number.isSafeInteger(id) || id < 1 || id > MAX_ID) return null;
      const row = await getClient().product.findUnique({ where: { id }, include });
      return row ? toProduct(row) : null;
    },
  };
}
