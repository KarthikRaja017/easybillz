import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Inter } from "next/font/google";
import "./globals.css";
import Providers from "./providers";
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["500","600","700","800"] });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
export const metadata: Metadata = { title: "EasyBillz — Restaurant Management, Made Easy", description: "Premium restaurant POS, kitchen, inventory, QR ordering and analytics for Indian restaurants." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className={`${jakarta.variable} ${inter.variable}`}><Providers>{children}</Providers></body></html>;
}
