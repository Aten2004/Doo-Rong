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

const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();

const SEO_TITLE = "ดูโรง (DooRong) — จำลองมุมมองที่นั่งโรงหนัง 3D ก่อนจองตั๋ว";
const SEO_DESC =
  "ดูโรง (DooRong / DOO RONG) เว็บจำลองมุมมอง 3D ระดับสายตาจากที่นั่งจริงในโรงภาพยนตร์ เช็กผังที่นั่ง ระยะห่างจอ มุมเงย จุดเสียงดีที่สุด และจำลองคนนั่งบังแถวหน้าก่อนกดจองตั๋ว";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: SEO_TITLE,
  description: SEO_DESC,
  applicationName: SITE.nameTh,
  keywords: [
    "ดูโรง",
    "DooRong",
    "Doorong",
    "DOO RONG",
    "จำลองมุมมองโรงหนัง",
    "เช็กที่นั่งโรงหนัง 3D",
    "ผังที่นั่งโรงหนัง",
    "มุมมองที่นั่ง IMAX",
    "3D cinema seat view",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  appleWebApp: {
    capable: true,
    title: SITE.nameTh,
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "th_TH",
    url: SITE.url,
    siteName: `${SITE.nameTh} (${SITE.brandShort})`,
    title: SEO_TITLE,
    description: SEO_DESC,
    images: [{ url: "/brand/doo-rong-logo.png", width: 512, height: 512, alt: "ดูโรง (DooRong) Logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_TITLE,
    description: SEO_DESC,
    images: ["/brand/doo-rong-logo.png"],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: `${SITE.nameTh} (${SITE.brandShort})`,
      alternateName: [SITE.brandShort, SITE.name, SITE.nameTh],
      url: SITE.url,
    },
    {
      "@type": "WebApplication",
      name: `${SITE.nameTh} (${SITE.brandShort})`,
      url: SITE.url,
      description: SEO_DESC,
      applicationCategory: "EntertainmentApplication",
      operatingSystem: "Any",
      inLanguage: "th",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "THB",
      },
    },
  ],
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
