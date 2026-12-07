
import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import HeaderNav from "@/components/HeaderNav";

export const metadata: Metadata = {
  title: "Digital Heroes Print",
  description:
    "Configure, design, proof and order print. Instant prices, real production files.",
};

const fontStyle = {
  "--font-display": "Arial, sans-serif",
  "--font-body": "Arial, sans-serif",
} as unknown as React.CSSProperties;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" style={fontStyle}>
      <body>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link
              href="/"
              className="font-display text-xl font-extrabold tracking-tight"
            >
              Digital Heroes <span className="text-signal">Print</span>
            </Link>
            <HeaderNav />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-5 py-10">
          {children}
        </main>
      </body>
    </html>
  );
}
