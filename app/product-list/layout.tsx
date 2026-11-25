import Link from "next/link";

// element wspólny dla sekcji: link do katalogu (także na stronie produktu) + sloty równoległe
export default function ProductListLayout({
  children,
  featured,
  modal,
}: LayoutProps<"/product-list">) {
  return (
    <section>
      <nav aria-label="Katalog" className="mb-4">
        <Link href="/product-list">← Katalog produktów</Link>
      </nav>
      <div className="flex flex-wrap gap-6">
        <div className="min-w-0 flex-[1_1_36rem]">{children}</div>
        {featured}
      </div>
      {modal}
    </section>
  );
}
