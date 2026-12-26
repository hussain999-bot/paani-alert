import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/providers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Paani Alert — Report water problems in Karachi",
    template: "%s · Paani Alert",
  },
  description:
    "Report water leaks and flooded streets in Karachi with a photo and location. Track every fix on a live map and hold your place in the water tanker queue.",
  keywords: ["Karachi", "water leak", "flooding", "water tanker", "Paani Alert", "civic reporting"],
  applicationName: "Paani Alert",
  openGraph: {
    title: "Paani Alert — Karachi water & rain watch",
    description: "Report leaks and flooded streets, track fixes on a live map, and join the water tanker queue.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0e7f78",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <Providers>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
