import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { SITE_DESCRIPTION, SITE_NAME, SITE_SHORT_NAME } from "@/lib/site";
import "./globals.css";
import { Providers } from "./providers";

// Self-hosted at build time by next/font – no request to Google from the browser.
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

// Icons, manifest and the link preview image are file conventions in this
// folder (icon.svg, favicon.ico, apple-icon.png, manifest.ts, opengraph-image.png).
// On Vercel the preview image URL is made absolute with the production domain.
export const metadata: Metadata = {
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  appleWebApp: { title: SITE_SHORT_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    locale: "de_AT",
    siteName: SITE_NAME,
    title: `${SITE_NAME} – wo ist Sprit gerade am günstigsten?`,
    description: "Super 95 und Diesel in deiner Nähe oder Region, auf Karte und Liste. Preise der E-Control.",
  },
  twitter: { card: "summary_large_image" },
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
    <html lang="de" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overscroll-none">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
