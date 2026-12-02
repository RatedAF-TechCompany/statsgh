import type { Metadata } from "next";
import "./globals.css";
// Fonts are self-hosted subset woff2 files declared in src/index.css (--font-serif, --font-ui).
// Only the serif normal face is preloaded: it is the LCP text (headline or lead) on every page.
const CRITICAL_FONT = "/fonts/statsgh-serif-v1.woff2";
import Providers from "./providers";
import { InstallPrompt } from "@/components/InstallPrompt";
import Script from "next/script";
import { PhotoFilterDefs } from "@/components/SiteTile";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { GA_ID } from "@/lib/ga";

// Cloudflare Web Analytics. The site is served by a Worker, so Cloudflare's automatic beacon
// injection never runs; load it explicitly on every page. "spa": true makes the beacon record
// client-side (Next.js router) navigations too. The token is public (it ships to the browser);
// set NEXT_PUBLIC_CF_BEACON_TOKEN at build time (Cloudflare dashboard > Web Analytics > site).
const CF_BEACON_TOKEN = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;

// No site-wide force-dynamic: home, section and article pages use ISR (revalidate 120s,
// plus on-demand revalidation via /api/revalidate); other pages opt into dynamic themselves.

export const metadata: Metadata = {
  title: "StatsGH – Ghana's Premier Data Journalism Platform",
  description:
    "Ghana's premier data journalism platform. We retell the story with numbers, openly sourced.",
  metadataBase: new URL("https://www.statsgh.com"),
  // Self-referencing canonical on every page (resolved against metadataBase); pages may override.
  alternates: {
    canonical: "./",
    types: { "application/rss+xml": [{ url: "https://www.statsgh.com/feed.xml", title: "StatsGH" }] },
  },
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  applicationName: "StatsGH",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    title: "StatsGH",
    capable: true,
    statusBarStyle: "default",
  },
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
  openGraph: {
    type: "website",
    url: "https://www.statsgh.com/",
    title: "StatsGH – Ghana's Premier Data Journalism Platform",
    description:
      "Ghana's premier data journalism platform. We retell the story with numbers, openly sourced.",
    siteName: "StatsGH",
    images: [
      {
        url: "/social/statsgh-og-1200x630.png",
        width: 1200,
        height: 630,
        alt: "StatsGH – Ghana's Premier Data Journalism Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@StatsGH",
    title: "StatsGH – Ghana's Premier Data Journalism Platform",
    description:
      "Ghana's premier data journalism platform. We retell the story with numbers, openly sourced.",
    images: [
      {
        url: "/social/statsgh-og-1200x630.png",
        alt: "StatsGH – Ghana's Premier Data Journalism Platform",
      },
    ],
  },
};

const ORG_LD = {
  "@context": "https://schema.org",
  "@type": ["Organization", "NewsMediaOrganization"],
  "@id": "https://www.statsgh.com/#organization",
  name: "StatsGH",
  url: "https://www.statsgh.com",
  alternateName: "StatsGH.com",
  logo: { "@type": "ImageObject", "@id": "https://www.statsgh.com/#logo", url: "https://www.statsgh.com/statsgh-logo.png", width: 1254, height: 1254 },
  image: "https://www.statsgh.com/icon-512.png",
  description: "Ghana data-journalism site. Every story is built around a real, sourced statistic.",
  areaServed: "Ghana",
  sameAs: ["https://x.com/StatsGH"],
  publishingPrinciples: "https://www.statsgh.com/editorial-standards",
  correctionsPolicy: "https://www.statsgh.com/corrections",
  ethicsPolicy: "https://www.statsgh.com/editorial-standards",
  verificationFactCheckingPolicy: "https://www.statsgh.com/about",
  diversityPolicy: "https://www.statsgh.com/editorial-standards",
  actionableFeedbackPolicy: "https://www.statsgh.com/corrections",
  masthead: "https://www.statsgh.com/about/team",
  ownershipFundingInfo: "https://www.statsgh.com/about/team#ownership",
  contactPoint: { "@type": "ContactPoint", contactType: "editorial", url: "https://www.statsgh.com/contact" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GH">
      <head>
        <link rel="preload" href={CRITICAL_FONT} as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_LD) }} />
        <PhotoFilterDefs />
        <Providers>{children}<InstallPrompt /></Providers>
        {GA_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_ID}', { send_page_view: false });
              `}
            </Script>
          </>
        ) : null}
        <GoogleAnalytics />
        {CF_BEACON_TOKEN ? (
          <Script
            id="cf-web-analytics"
            src="https://static.cloudflareinsights.com/beacon.min.js"
            strategy="lazyOnload"
            data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN, spa: true })}
          />
        ) : null}
      </body>
    </html>
  );
}
