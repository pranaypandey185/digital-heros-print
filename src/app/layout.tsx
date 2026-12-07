import type { Metadata } from "next";
import Link from "next/link";
import { Archivo, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import HeaderNav from "@/components/HeaderNav";

const display = Archivo({ subsets: ["latin"], variable: "--font-display", weight: ["600", "800"] });
const body = IBM_Plex_Sans({ subsets: ["latin"], variable: "--font-body", weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Digital Heroes Print",
  description: "Configure, design, proof and order print. Instant prices, real production files.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link href="/" className="font-display text-xl font-extrabold tracking-tight">
              Digital Heroes <span className="text-signal">Print</span>
            </Link>
            <HeaderNav />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-10">{children}</main>
      </body>
    </html>
  );
}
