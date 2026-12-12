import type { Metadata } from "next";
import { connection } from "next/server";
import Form from "next/form";
import Link from "next/link";
import AddToCartButton from "@/components/cart/AddToCartButton";
import ProductImage from "@/components/ProductImage";
import StockLabel from "@/components/StockLabel";
import { formatPrice } from "@/lib/format";
import { productRepository } from "@/lib/products";
import { TYPE_LABELS } from "@/lib/products/labels";
import { parseCatalogParams } from "@/lib/products/route-params";

export const metadata: Metadata = { title: "Produkty" };

const field = "mt-1 block w-full rounded-md border border-slate-400 bg-white px-2 py-1.5";

export default async function ProductListPage({ searchParams }: PageProps<"/product-list">) {
  await connection(); // aktualne dane z bazy przy każdym żądaniu
  // searchParams to Promise ze zwykłym obiektem (string | string[] | undefined)
  const { state, criteria, issues } = parseCatalogParams(await searchParams);
  const products = await productRepository.getProducts(criteria);

  return (
    <>
      <h1>Katalog produktów</h1>

      {/* key: po Wstecz/Dalej i zmianie URL formularz jest tworzony od nowa z wartościami z adresu */}
      <Form
        action="/product-list"
        key={`${state.type}|${state.stock}|${state.sort}`}
        className="mb-4 grid gap-3 rounded-lg border border-slate-300 bg-white p-3 sm:grid-cols-[repeat(3,1fr)_auto] sm:items-end"
      >
        <div>
          <label htmlFor="f-type">Kategoria</label>
          <select id="f-type" name="type" defaultValue={state.type} className={field}>
            <option value="all">Wszystkie</option>
            {(["cpu", "gpu", "ram", "disk"] as const).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-stock">Dostępność</label>
          <select id="f-stock" name="stock" defaultValue={state.stock} className={field}>
            <option value="all">Wszystkie</option>
            <option value="available">Dostępne</option>
            <option value="unavailable">Niedostępne</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-sort">Sortowanie</label>
          <select id="f-sort" name="sort" defaultValue={state.sort} className={field}>
            <option value="name">Nazwa rosnąco</option>
            <option value="newest">Najnowsze</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="button">
            Zastosuj
          </button>
          <Link href="/product-list" className="rounded-md border border-slate-400 bg-white px-4 py-2 no-underline">
            Wyczyść
          </Link>
        </div>
      </Form>

      {issues.length > 0 && (
        <ul role="status" className="mb-4 rounded-md border border-amber-400 bg-amber-50 p-3 text-amber-900">
          {issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}

      {products.length === 0 ? (
        <div className="notice">
          <p>Brak produktów spełniających wybrane kryteria.</p>
          <Link href="/product-list">Wyczyść filtry</Link>
        </div>
      ) : (
        <>
          <p aria-live="polite">Liczba produktów: {products.length}</p>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
            {products.map((p) => (
              <li key={p.id} className="rounded-lg border border-slate-300 bg-white p-3">
                <ProductImage product={p} sizes="(max-width: 640px) 100vw, 224px" />
                <h2 className="mt-3 mb-1 text-base font-semibold">
                  <Link href={`/product-list/${p.id}`}>{p.name}</Link>
                </h2>
                <p className="mb-1">{TYPE_LABELS[p.type]}</p>
                <p className="mb-1 font-bold">{formatPrice(p.price)}</p>
                <p className="mb-0">
                  <StockLabel amount={p.amount} />
                </p>
                <AddToCartButton productId={p.id} available={p.amount > 0} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
