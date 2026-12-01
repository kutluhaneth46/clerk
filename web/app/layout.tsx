import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://clerk.kutluhaneth.com"),
  title: "Clerk · my ops agent on Celo",
  description:
    "Clerk signs in to my vendor sites without seeing the password, pays per request over x402 and acts from my Altana wallet under a session key I can revoke in one transaction.",
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
