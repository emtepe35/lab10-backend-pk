import type { Product, ProductType } from "../lib/products/types.ts";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES: ProductType[] = ["cpu", "gpu", "ram", "disk"];

const NAMES: Record<ProductType, string[]> = {
  cpu: ["Procesor Ryzen", "Procesor Core", "Procesor Łódź", "procesor xeon", "PROCESOR ATHLON"],
  gpu: ["Karta graficzna GeForce", "Karta graficzna Radeon", "Karta Żółwik", "karta arc"],
  ram: ["Pamięć DDR4", "Pamięć DDR5", "Pamięć Ćwierć", "PAMIĘĆ SO-DIMM"],
  disk: ["Dysk SSD", "Dysk HDD", "Dysk Ąkacja NVMe", "dysk m.2"],
};

const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function generateProducts(seed = 2026, count = 100): Product[] {
  const rnd = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  const codes = new Set<string>();
  const start = Date.UTC(2025, 0, 1);
  const span = 700 * 24 * 3600 * 1000;

  const products: Product[] = [];
  for (let id = 1; id <= count; id++) {
    const type = TYPES[(id - 1) % TYPES.length]; // wszystkie kategorie
    const names = NAMES[type];
    let name = `${names[int(0, names.length - 1)]} ${int(100, 999)}`;
    if (id === 5) name = "Procesor Łódź 500"; // polskie znaki
    if (id === 6) name = "PROCESOR ŁÓDŹ 500"; // inna wielkość liter
    if (id === 7) name = "Karta graficzna Żółwik"; // identyczna nazwa, różne ID
    if (id === 11) name = "Karta graficzna Żółwik";
    if (id === 12) name = "Dysk Ą NVMe"; // NFC
    if (id === 16) name = "Dysk Ą NVMe"; // NFD tej samej nazwy

    let code: string;
    do {
      code = Array.from({ length: 10 }, () => CODE_CHARS[int(0, 35)]).join("");
    } while (codes.has(code));
    codes.add(code);

    products.push({
      id,
      code,
      name,
      type,
      price: int(0, 1) === 0 && id % 25 === 0 ? 0 : int(1999, 799999),
      amount: id % 6 === 0 ? 0 : int(1, 120), // co szósty niedostępny
      description: `Przykładowy opis produktu nr ${id} (${type}).`,
      date: new Date(start + Math.floor(rnd() * span)).toISOString(),
      image: `/images/products/${type}.webp`,
    });
  }
  return products;
}
