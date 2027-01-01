"use client";

import { useEffect } from "react";
import Link from "next/link";
import Script from "next/script";
import { EditorialHeader } from "@/components/intelligence/EditorialHeader";
import { EditorialFooter } from "@/components/intelligence/EditorialFooter";

export interface AnalysisItem {
  id: string;
  title: string;
  href: string;
  kicker: string;
  summary: string;
  publishedAt: string;
  authorName: string;
}

declare global {
  interface Window {
    StatsGHBootDashboard?: () => void;
    echarts?: unknown;
  }
}

const EXPLORE_LINKS = [
  { label: "Economic indicators", href: "/indicators", note: "Headline macro series and historical benchmarks" },
  { label: "Inflation tracker", href: "/trackers/cpi", note: "Monthly consumer price index and food inflation" },
  { label: "Fuel and cedi tracker", href: "/trackers/fuel-and-cedi", note: "Interbank FX rates and domestic pump prices" },
  { label: "Ghana Stock Exchange", href: "/markets/gse", note: "Listed equities, indices and market capitalisation" },
  { label: "Interactive dashboards", href: "/dashboards", note: "Topic dashboards across economy and public finance" },
  { label: "Data explorer", href: "/explorer", note: "Query and compare StatsGH statistical series" },
  { label: "Reports and briefs", href: "/reports", note: "Long-form statistical notes and public-finance studies" },
  { label: "Data vault", href: "/data-vault", note: "Archive of verified datasets and source releases" },
];

function formatDateLondon(iso: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/London",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export default function IntelligenceDashboard({
  latestAnalysis = [],
}: {
  latestAnalysis?: AnalysisItem[];
}) {
  useEffect(() => {
    const linkId = "sgh-intelligence-css";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "/intelligence/assets/dashboard.css?v=20";
      document.head.appendChild(link);
    }

    if (window.echarts && window.StatsGHBootDashboard) {
      window.StatsGHBootDashboard();
    }
  }, []);

  return (
    <div className="ed-page min-h-screen flex flex-col">
      <link rel="stylesheet" href="/intelligence/assets/dashboard.css?v=20" />
      <EditorialHeader />

      <main id="intelligence-main" className="ed-main flex-1">
        {/* Page Introduction — renders immediately on SSR */}
        <section className="ed-intro" aria-labelledby="ed-page-title">
          <div className="ed-container">
            <div className="ed-kicker ed-kicker-red">STATSGH INTELLIGENCE</div>
            <h1 id="ed-page-title" className="ed-page-headline">
              Ghana, in numbers
            </h1>
            <p className="ed-page-deck">
              The figures shaping Ghana’s economy, markets and public policy.
            </p>
            <div className="ed-intro-meta">
              <span id="ed-updated-stamp">Latest verified data · Updated 1 January 2027, 21:54 GMT</span>
              <span className="ed-meta-sep" aria-hidden="true">|</span>
              <a
                href="#methods"
                className="ed-meta-link"
                onClick={(e) => {
                  const methodsBtn = document.querySelector<HTMLButtonElement>('[data-tab="methods"]');
                  if (methodsBtn) {
                    e.preventDefault();
                    methodsBtn.click();
                    methodsBtn.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }}
              >
                Sources and methodology
              </a>
            </div>
          </div>
        </section>

        {/* Interactive Intelligence Engine Mount */}
        <div
          id="statsgh-dashboard"
          className="sgh-dash-root"
          data-base-url="/intelligence/data"
          data-logo-url="/statsgh-logo.png"
          data-standalone="false"
        >
          <div className="ed-container">
            <div className="ed-skeleton-lead" aria-live="polite" aria-busy="true">
              <div className="ed-skeleton-rule" />
              <p className="ed-skeleton-note">Preparing verified series…</p>
            </div>
          </div>
        </div>

        {/* Latest Analysis — Real StatsGH journalism */}
        {latestAnalysis.length > 0 && (
          <section className="ed-section ed-analysis-section" aria-labelledby="ed-analysis-heading">
            <div className="ed-container">
              <div className="ed-section-rule" />
              <div className="ed-kicker">LATEST ANALYSIS</div>
              <h2 id="ed-analysis-heading" className="ed-section-title">
                Reporting behind the numbers
              </h2>
              <div className="ed-analysis-list">
                {latestAnalysis.map((item) => (
                  <article key={item.id} className="ed-analysis-item">
                    <div className="ed-kicker ed-kicker-muted">{item.kicker}</div>
                    <h3 className="ed-analysis-headline">
                      <Link href={item.href}>{item.title}</Link>
                    </h3>
                    {item.summary && <p className="ed-analysis-summary">{item.summary}</p>}
                    <div className="ed-analysis-meta">
                      {item.publishedAt && <span>{formatDateLondon(item.publishedAt)}</span>}
                      {item.publishedAt && item.authorName && (
                        <span className="ed-meta-sep" aria-hidden="true">·</span>
                      )}
                      {item.authorName && <span>{item.authorName}</span>}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Explore the Data */}
        <section className="ed-section ed-explore-section" aria-labelledby="ed-explore-heading">
          <div className="ed-container">
            <div className="ed-section-rule" />
            <div className="ed-kicker">EXPLORE THE DATA</div>
            <h2 id="ed-explore-heading" className="ed-section-title">
              Tools, trackers and reference tables
            </h2>
            <ul className="ed-explore-grid">
              {EXPLORE_LINKS.map((item) => (
                <li key={item.href} className="ed-explore-item">
                  <Link href={item.href} className="ed-explore-link">
                    <span className="ed-explore-label">{item.label}</span>
                    <span className="ed-explore-note">{item.note}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <EditorialFooter />

      <Script
        id="sgh-echarts"
        src="/intelligence/assets/echarts.min.js"
        strategy="afterInteractive"
        onLoad={() => {
          if (window.StatsGHBootDashboard) window.StatsGHBootDashboard();
        }}
      />
      <Script
        id="sgh-dashboard-engine"
        src="/intelligence/assets/dashboard.js?v=20"
        strategy="afterInteractive"
        onLoad={() => {
          if (window.echarts && window.StatsGHBootDashboard) {
            window.StatsGHBootDashboard();
          }
        }}
      />
    </div>
  );
}
