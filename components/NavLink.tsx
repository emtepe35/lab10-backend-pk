"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const exact = pathname === href;
  // sekcja: dokładna ścieżka albo ścieżka zagnieżdżona na granicy segmentu
  // (/product-list/5 tak, /product-list-old nie); strona główna tylko dokładnie
  const inSection = href !== "/" && pathname.startsWith(href + "/");
  return (
    <Link href={href} aria-current={exact ? "page" : inSection ? "true" : undefined}>
      {children}
    </Link>
  );
}
