import type { Metadata } from "next";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sklep komputerowy", template: "%s | Sklep komputerowy" },
  description: "Sklep komputerowy – projekt na zajęcia z programowania BackEnd (Lab 06).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl">
      <body>
        <a className="skip-link" href="#content">
          Przejdź do treści
        </a>
        <SiteHeader />
        <main id="content" className="container">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
