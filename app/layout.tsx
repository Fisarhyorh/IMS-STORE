import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import { CartProvider } from "@/lib/cart";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: "A demo shop that shows how an inventory management system tracks stock, orders and deliveries.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <CartProvider>
          <Header />
          <p className="bg-tag-tint px-4 py-1.5 text-center text-[13px] text-ink">
            This is a demo shop built to show how stock is tracked. Nothing ordered here will be delivered.
          </p>
          <div className="flex-1">{children}</div>
        </CartProvider>
      </body>
    </html>
  );
}
