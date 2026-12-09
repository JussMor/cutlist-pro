import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import "./globals.css";
import { cn } from "@/lib/utils";

// Inter 4.1 (SIL OFL, see app/fonts/README.md), self-hosted: no runtime call to a font CDN.
const inter = localFont({
  src: "./fonts/InterVariable-latin.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Panelex Pro",
  description: "Cotizaciones y despiece para taller",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#121110",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={cn("font-sans", inter.variable)}>
      <body>{children}</body>
    </html>
  );
}
