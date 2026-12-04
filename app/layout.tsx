import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const serif = Newsreader({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://fuisloy.dev"),
  title: "James Tran",
  description: "James Tran (Trần Hải Dương) — researcher, teacher and builder. Mostly, I make cool stuff.",
  openGraph: { title: "James Tran", description: "Mostly, I make cool stuff.", url: "https://fuisloy.dev", type: "website" },
};

export const viewport: Viewport = { themeColor: "#0b0d14" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="day" className={`${serif.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
