import type { Metadata, Viewport } from "next";
import { Inter, Prompt } from "next/font/google";
import "./globals.css";
import { SITE } from "@/config/site";
import PwaRegistrar from "@/components/pwa/PwaRegistrar";

const prompt = Prompt({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-prompt",
  display: "swap",
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: `${SITE.name} (${SITE.nameTh}) — 3D Cinema Seat POV Simulator`,
  description: `${SITE.tagline} · ${SITE.taglineEn}`,
  applicationName: SITE.nameTh,
  appleWebApp: {
    capable: true,
    title: SITE.nameTh,
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: `${SITE.name} (${SITE.nameTh}) — 3D Cinema Seat POV Simulator`,
    description: `${SITE.tagline} · ${SITE.taglineEn}`,
    images: [{ url: "/brand/doo-rong-logo.png", width: 512, height: 512, alt: "DOO RONG (ดูโรง) Logo" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0D12",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" suppressHydrationWarning className={`${prompt.variable} ${inter.variable}`}>
      <body suppressHydrationWarning className="min-h-dvh bg-obsidian font-sans text-zinc-100 antialiased">
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
