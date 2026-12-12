import Link from "next/link";
import UserMenu from "./auth/UserMenu";
import LayoutCounter from "./LayoutCounter";
import NavLink from "./NavLink";

const links = [
  { href: "/", label: "Start" },
  { href: "/product-list", label: "Produkty" },
  { href: "/catalog", label: "Kategorie" },
  { href: "/basket", label: "Koszyk" },
  { href: "/order-history", label: "Historia zamówień" },
  { href: "/about", label: "O sklepie" },
];

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          Sklep komputerowy
        </Link>
        <nav aria-label="Główna nawigacja">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <NavLink href={l.href}>{l.label}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <UserMenu />
        <LayoutCounter />
      </div>
    </header>
  );
}
