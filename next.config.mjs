import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const routerShim = path.resolve(__dirname, "src/compat/react-router-dom.tsx");

// Content-Security-Policy, shipped as Report-Only first. Sources are derived
// from the code: Supabase (REST, auth, realtime, edge functions such as
// article-reader), https images (article heroes, DiceBear avatars, remote
// photos), and arbitrary https video iframes (article video_url). Next.js
// injects inline bootstrap scripts, so 'unsafe-inline' is needed for
// script-src until nonces are added. Switch the header name to
// "Content-Security-Policy" once the report-only run is clean.
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://challenges.cloudflare.com https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cloudflareinsights.com https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://region1.google-analytics.com https://*.analytics.google.com",
  "frame-src https:",
  "media-src 'self' https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];
const csp = (frameAncestors) => [...CSP_DIRECTIVES, `frame-ancestors ${frameAncestors}`].join("; ");

const BASE_SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
];

/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Don't advertise the framework in an X-Powered-By header.
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Everything except /embed/* (chart embeds are meant to be iframed by
        // other sites, see EmbedShare) is non-frameable.
        source: "/((?!embed(?:/|$)).*)",
        headers: [
          ...BASE_SECURITY_HEADERS,
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy-Report-Only", value: csp("'none'") },
        ],
      },
      {
        source: "/embed/:path*",
        headers: [
          ...BASE_SECURITY_HEADERS,
          { key: "Content-Security-Policy-Report-Only", value: csp("*") },
        ],
      },
    ];
  },
  // The codebase reads NEXT_PUBLIC_SUPABASE_* but the project env only defines
  // VITE_SUPABASE_*. Map them so the values are inlined at build time on any
  // host. These values are public by design (they ship to the browser; RLS
  // protects the data), so literal fallbacks are safe and keep the build
  // working even where .env is not present.
  env: {
    // Cloudflare Web Analytics site token (public, not a secret). Empty = beacon not rendered.
    NEXT_PUBLIC_CF_BEACON_TOKEN: process.env.NEXT_PUBLIC_CF_BEACON_TOKEN ?? process.env.CF_BEACON_TOKEN ?? "",
    // GA4 measurement ID (public, form G-XXXXXXXX). Empty = tag not rendered. Set at build time.
    NEXT_PUBLIC_GA_ID: process.env.NEXT_PUBLIC_GA_ID ?? "G-YW3MZTP16K",
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ??
      process.env.VITE_SUPABASE_URL ??
      "https://rscqxztgtpcifcqxjskh.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJzY3F4enRndHBjaWZjcXhqc2toIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NjQyMDEsImV4cCI6MjEwODU0MDIwMX0.pAMIqM7uhLcOC0MWr9b9qV1mVHX234lICfQ6vwUq2nM",
  },
  // The existing codebase predates Next's lint/type strictness and the old
  // Vite build never enforced them. Don't let lint/type errors gate the build.
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  // Pin the workspace root to this project (a stray parent lockfile otherwise
  // confuses Next's root inference).
  outputFileTracingRoot: __dirname,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "statsgh.com",
      },
      {
        protocol: "https",
        hostname: "www.statsgh.com",
      },
      {
        protocol: "https",
        hostname: "rscqxztgtpcifcqxjskh.supabase.co",
      },
    ],
  },
  // Pin root + map the slice of react-router-dom the app uses onto Next's router.
  turbopack: {
    root: __dirname,
    resolveAlias: {
      "react-router-dom": routerShim,
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "react-router-dom": routerShim,
    };
    return config;
  },
  async redirects() {
    const pair = (from, to) => [
      { source: from, destination: to, permanent: true },
      { source: `${from}/:path*`, destination: to, permanent: true },
    ];
    return [
      { source: "/regulation-and-policy/baffour-awuah-pleads-not-guilty-sic-life-ghs-9-85-million-loss", destination: "/crime-justice/baffour-awuah-pleads-not-guilty-sic-life-ghs-9-85-million-loss", statusCode: 301 },
      { source: "/regulation-and-policy/media-worker-journalist-remanded-alleged-ghc800000-spiritual-fraud", destination: "/crime-justice/media-worker-journalist-remanded-alleged-ghc800000-spiritual-fraud", statusCode: 301 },
      { source: "/regulation-and-policy/naimos-seizes-10-excavators-river-pra-illegal-mining-raids", destination: "/crime-justice/naimos-seizes-10-excavators-river-pra-illegal-mining-raids", statusCode: 301 },
      { source: "/regulation-and-policy/nchiraa-yam-festival-shooting-two-killed-14-injured", destination: "/crime-justice/nchiraa-yam-festival-shooting-two-killed-14-injured", statusCode: 301 },
      { source: "/regulation-and-policy/nsa-director-general-suspended-world-cup-visa-probe", destination: "/crime-justice/nsa-director-general-suspended-world-cup-visa-probe", statusCode: 301 },
      { source: "/regulation-and-policy/tamale-three-children-found-dead-car-boot-murder-investigation", destination: "/crime-justice/tamale-three-children-found-dead-car-boot-murder-investigation", statusCode: 301 },
      // Apex → www (worker-entry.ts also enforces this at the edge)
      { source: "/:path*", has: [{ type: "host", value: "statsgh.com" }], destination: "https://www.statsgh.com/:path*", statusCode: 301 },
      { source: "/editorial-policy", destination: "/editorial-standards", statusCode: 301 },
      // RSS aliases
      { source: "/rss.xml", destination: "/feed.xml", permanent: true },
      { source: "/rss", destination: "/feed.xml", permanent: true },
      { source: "/feed", destination: "/feed.xml", permanent: true },
      // Publisher-info aliases (Google News transparency)
      { source: "/ownership", destination: "/about/team#ownership", permanent: true },
      { source: "/masthead", destination: "/about/team#ownership", permanent: true },
      { source: "/team", destination: "/about/team", permanent: true },
      // Old category slugs → new category slugs
      ...pair("/democracy", "/politics-policy"),
      ...pair("/energy", "/energy-resources"),
      ...pair("/environment", "/energy-resources"),
      ...pair("/national-accounts", "/public-finance"),
      ...pair("/prices-and-consumption", "/macroeconomy"),
      ...pair("/speeches-and-press-releases", "/news"),
      ...pair("/culture-and-leisure", "/news"),
      ...pair("/social-services", "/news"),
      { source: "/population/:path+", destination: "/economy", permanent: true },
      // Old section slugs still reported as 404 in Search Console (6 Nov 2026). Exact paths only:
      // /<old-slug>/<story> is left to the article route (same story) or the edge fallback.
      { source: "/annual-budgets", destination: "/public-finance", permanent: true },
      { source: "/environment-and-sustainability", destination: "/energy-resources", permanent: true },
      { source: "/education-and-skills", destination: "/research", permanent: true },
      { source: "/charts-explainers", destination: "/explainers", permanent: true },
      { source: "/economic-policy", destination: "/economy", permanent: true },

      // Old article listing patterns (/article/:slug handled by app/article/[slug]).
      // /news/<slug> is left to the article route: a real story 301s to its canonical URL,
      // anything else 404s and the edge worker sends it to /news.
      { source: "/article", destination: "/news", permanent: true },

      // Legacy /category/<slug> → current section slugs (specific before catch-all)
      ...pair("/category/business", "/business"),
      ...pair("/category/economy", "/economy"),
      ...pair("/category/markets", "/markets-data"),
      ...pair("/category/markets-data", "/markets-data"),
      ...pair("/category/politics", "/politics-policy"),
      ...pair("/category/politics-policy", "/politics-policy"),
      ...pair("/category/energy", "/energy-resources"),
      ...pair("/category/energy-resources", "/energy-resources"),
      ...pair("/category/agriculture", "/agriculture"),
      ...pair("/category/technology", "/technology"),
      ...pair("/category/companies", "/companies"),
      ...pair("/category/analysis", "/opinion-analysis"),
      ...pair("/category/opinion", "/opinion-analysis"),
      ...pair("/category/opinion-analysis", "/opinion-analysis"),
      ...pair("/category/research", "/research"),
      ...pair("/category/financial-literacy", "/financial-literacy"),
      ...pair("/category/world", "/world"),
      ...pair("/category/top-stories", "/news"),
      // Unknown legacy category → latest-news index (final fallback; a homepage redirect reads as a soft 404)
      { source: "/category", destination: "/news", permanent: true },
      { source: "/category/:path*", destination: "/news", permanent: true },

      // 1 Jan 2027: dead URLs seen as "Article not found" in GA4, or unpublished
      // duplicates, where one live story is the clear equivalent. No republishing.
      { source: "/politics-and-policy/mahama-calls-north-south-development-gap-a-security-threat-at-bolgatanga-airport-event", destination: "/regulation-and-policy/mahama-calls-north-south-development-gap-a-security-threat-at-bolgatanga-airport-event-2026-12", statusCode: 301 },
      { source: "/politics-and-policy/184-mps-must-back-the-dual-citizenship-bill-but-the-last-roll-call-counted-108", destination: "/regulation-and-policy/184-mps-must-back-the-dual-citizenship-bill-but-the-last-roll-call-counted-108-2026-12", statusCode: 301 },
      { source: "/banking-and-finance/ghana-banks-sell-dollars-at-gh12-30-to-gh12-50", destination: "/banking-and-finance/ghana-banks-sell-dollars-at-ghc12-30-to-ghc12-50-my8sjkm4", statusCode: 301 },
      { source: "/infrastructure-and-transport/ghana-passenger-arrivals-rise-23-percent-first-seven-months-2026-mvcn82h5", destination: "/infrastructure-and-transport/ghana-airport-passenger-arrivals-jump-23-percent-first-seven-months-2026-mv895dnp", statusCode: 301 },
      { source: "/business/ghana-stock-exchange-to-get-2-more-bank-listings-in-2027-worth-ghs-1-65-billion", destination: "/banking-and-finance/ghana-stock-exchange-to-get-2-more-bank-listings-in-2027-mxzdwev4", statusCode: 301 },
      { source: "/economy/ghana-cedi-loses-12-4-against-dollar-in-2026-electricity-up-3-8", destination: "/macroeconomy/ghana-cedi-loses-12-4-against-dollar-in-2026-my437n1y", statusCode: 301 },
      { source: "/business/gexim-to-replicate-northshore-apparel-model-in-three-regions-in-2027-with-10000-jobs", destination: "/trade-and-industry/gexim-to-replicate-northshore-apparel-model-mxzg0yfe", statusCode: 301 },
      { source: "/technology/ghana-aims-to-create-digital-solutions-with-10-billion-new-economy-agenda", destination: "/technology-and-digital-economy/ghana-aims-to-create-digital-solutions-my78t0ht", statusCode: 301 },
      { source: "/business/ghana-stock-exchange-gains-momentum-with-fidelity-bank-listing-1-65-billion-cedis-share-offer", destination: "/banking-and-finance/fidelity-bank-ghana-stock-exchange-listing-mxzswfk7", statusCode: 301 },
      { source: "/posts/ghana-launches-ghs15-98-billion-bond-buyback", destination: "/public-finance/ghana-bond-buyback-my2hd2cb", statusCode: 301 },
      { source: "/health/ghana-gets-8-mri-machines-and-10-ct-scanners-for-14-hospitals-from-february", destination: "/public-finance/ghana-gets-new-medical-equipment-my8z03n0", statusCode: 301 },
      { source: "/markets/gse-index-gains-0-32-as-ecobank-transnational-rises-39-in-5-sessions", destination: "/markets/gse-index-gains-032percent-my97jpsx", statusCode: 301 },
      { source: "/markets/ghana-cedi-rises-1-5-as-goldbod-increases-forex-supply", destination: "/markets/ghana-cedi-rises-1-5-percent-myavjrkm", statusCode: 301 },
      { source: "/markets-and-data/ghana-stock-exchange-gains-56-5-percent-in-november-2026-with-ghs-257-6-billion-market-capitalisation", destination: "/markets/gse-up-565-in-november-2026-my7hdmly", statusCode: 301 },
      // Unpublished duplicates / same-event drafts, redirected to the surviving story.
      { source: "/trade-and-industry/ghana-bauxite-company-secures-250m-expansion-deal-with-ecobank-mvz01aiv", destination: "/macroeconomy/gbc-and-ecobank-sign-250m-deal-to-boost-local-bauxite-processing-mvtjxl07", statusCode: 301 },
      { source: "/labour-and-jobs/ghana-heat-stress-job-losses-mvxst79l", destination: "/labour-and-jobs/ghana-heat-stress-jobs-loss-mvwp5qjm", statusCode: 301 },
      { source: "/energy-and-utilities/ghana-cuts-power-exports-mxfx0nr6", destination: "/energy-and-utilities/ghana-cut-scheduled-peak-hour-power-exports-89-percent-to-40-mw-against-a-331-mw-shortfall-2026-12", statusCode: 301 },
      { source: "/agriculture-and-commodities/ghana-poultry-farmers-dispute-government-claim-on-local-chicken-prices-mvynw4vl", destination: "/agriculture-and-commodities/ghana-chicken-prices-processing-gaps-mvxbb28k", statusCode: 301 },
      { source: "/technology-and-digital-economy/mtn-ghana-mobile-money-transactions-mvw2aqfv", destination: "/technology-and-digital-economy/mtn-ghana-mobile-money-transaction-value-grows-44-4-mvtjwzdg", statusCode: 301 },
      // Old nested /business/<section>/<slug> paths and a citation glued onto a live story URL.
      { source: "/business/banking-and-finance/ghana-welcomes-256-banking-professionals-amid-ai-and-cybersecurity-shifts", destination: "/banking-and-finance/ghana-banking-professionals-ai-cybersecurity-my0zraqs", statusCode: 301 },
      { source: "/indicators/inflation", destination: "/indicators/inflation-rate", statusCode: 301 },
      // Old /author/<slug> paths. /authors/<slug> then keeps the public profiles and 301s the rest.
      { source: "/author/:slug", destination: "/authors/:slug", statusCode: 301 },
      { source: "/author", destination: "/authors", statusCode: 301 },
    ];
  },
};

export default nextConfig;
