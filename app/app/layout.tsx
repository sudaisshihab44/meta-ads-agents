import type { Metadata } from "next";
import { Gabarito, Gochi_Hand, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const display = Gabarito({ subsets: ["latin", "latin-ext"], variable: "--font-gabarito", display: "swap" }); // headlines
const note = Gochi_Hand({ subsets: ["latin"], weight: "400", variable: "--font-gochi", display: "swap" }); // handwritten notes

export const metadata: Metadata = {
  title: "Control",
  description: "Meta ads for agencies and their clients, judged against real profit.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable} ${note.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
