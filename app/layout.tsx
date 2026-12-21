import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { PasswordRecoveryRedirect } from "@/components/password-recovery-redirect";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

const description = "Buy, sell, give away and request dorm items at Rose Hill and Lincoln Center. Join DormLoot with your .edu email.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.dormloot.com"),
  title: "DormLoot | Student marketplace at Fordham",
  description,
  openGraph: {
    title: "DormLoot | Rose Hill & Lincoln Center",
    description,
    siteName: "DormLoot",
    type: "website",
    images: [{ url: "/campus-exchange.webp", width: 1120, height: 747, alt: "A moving box full of dorm essentials" }]
  },
  twitter: { card: "summary_large_image" }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="flex min-h-[100dvh] flex-col antialiased">
        <PasswordRecoveryRedirect />
        <Navbar />
        <div className="flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
