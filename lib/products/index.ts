import "server-only";
import { getPrisma } from "@/lib/db";
import { createPrismaProductRepository } from "./prisma-repository.ts";

// źródłem danych sklepu jest PostgreSQL (data/products.json służy już tylko do seeda i testów)
export const productRepository = createPrismaProductRepository(getPrisma);
export type { Product, ProductCriteria, ProductRepository } from "./types.ts";
