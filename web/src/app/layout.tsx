import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const description = "Turn a short video into an animated WhatsApp sticker that plays its own sound. Free, in your browser.";

export const metadata: Metadata = {
  metadataBase: new URL("https://sticker.mursal.dev"),
  title: "Vibesticker — WhatsApp stickers with sound",
  description,
  alternates: { canonical: "/" },
  openGraph: { title: "Vibesticker — WhatsApp stickers with sound", description, url: "/", siteName: "Vibesticker", type: "website" },
  twitter: { card: "summary", title: "Vibesticker — WhatsApp stickers with sound", description },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1120" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
