import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Spritpreis-Finder",
  description: "Wo ist Sprit gerade am günstigsten? Aktuelle Preise für Super 95 und Diesel in Österreich.",
  appleWebApp: { title: "Spritpreise", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Full screen incl. notch area; the layout pads with env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="flex min-h-full flex-col overscroll-none">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
