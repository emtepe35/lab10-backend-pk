export const PRODUCT_TYPES = ["cpu", "gpu", "ram", "disk"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export interface Product {
  id: number;
  code: string;
  name: string;
  type: ProductType;
  /** cena w groszach */
  price: number;
  /** stan w sztukach */
  amount: number;
  description: string;
  /** UTC, YYYY-MM-DDTHH:mm:ss.sssZ */
  date: string;
  image: string;
}

export type ProductSort = "name" | "newest";
export type ProductStock = "available" | "unavailable";

export interface ProductCriteria {
  type?: ProductType;
  stock?: ProductStock;
  sort?: ProductSort;
}

export interface ProductRepository {
  getProducts(criteria: ProductCriteria): Promise<Product[]>;
  getProductById(id: number): Promise<Product | null>;
}
