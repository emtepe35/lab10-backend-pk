import { writeFileSync } from "node:fs";
import { generateProducts } from "../data/generator.ts";
import { validateProducts } from "../lib/products/validation.ts";

const seed = Number(process.argv[2] ?? 2026);
const products = validateProducts(generateProducts(seed));
writeFileSync(
  new URL("../data/products.json", import.meta.url),
  JSON.stringify(products, null, 2) + "\n",
);
console.log(`Zapisano ${products.length} produktów (seed ${seed})`);
