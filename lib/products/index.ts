import "server-only";
import rawProducts from "@/data/products.json";
import { createProductRepository } from "./json-repository.ts";

export const productRepository = createProductRepository(() => rawProducts);
export type { Product, ProductCriteria, ProductRepository } from "./types.ts";
