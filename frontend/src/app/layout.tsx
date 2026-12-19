import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import Providers from "./providers";

/* EasyBillz type system — Bricolage Grotesque for display/headings,
   Instrument Sans for body, UI and data. Loaded once here; every surface
   (app, auth, marketing) inherits it via the CSS variables below. */
const display = Bricolage_Grotesque({
  subsets: ["latin"], variable: "--font-display",
  weight: ["500", "600", "700", "800"], display: "swap",
});
const sans = Instrument_Sans({
  subsets: ["latin"], variable: "--font-sans",
  weight: ["400", "500", "600", "700"], display: "swap",
});

export const metadata: Metadata = {
  title: { default: "EasyBillz — Restaurant Management, Made Easy", template: "%s · EasyBillz" },
  description: "Premium restaurant POS, kitchen display, QR ordering, inventory, loyalty and analytics for Indian restaurants — one login for the whole outlet.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};
export const viewport: Viewport = { themeColor: "#6D4AFF", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${sans.variable} font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
