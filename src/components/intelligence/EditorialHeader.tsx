"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Search, Menu, X, ChevronDown } from "lucide-react";
import statsghLogoImport from "@/assets/statsgh-logo-header.png";

const statsghLogo: string = (statsghLogoImport as { src?: string })?.src ?? (statsghLogoImport as unknown as string);

const PRIMARY_NAV = [
  { label: "Top Stories", href: "/", active: false },
  { label: "Economy", href: "/economy", active: false },
  { label: "Markets", href: "/markets/forex", active: false },
  { label: "Intelligence", href: "/intelligence", active: true },
  { label: "Reports", href: "/reports", active: false },
];

const MORE_GROUPS = [
  {
    heading: "Data & Trackers",
    links: [
      { label: "Indicators", href: "/indicators" },
      { label: "Dashboards", href: "/dashboards" },
      { label: "Markets & Data", href: "/markets-data" },
      { label: "GSE", href: "/markets/gse" },
      { label: "GSE Heat Map", href: "/markets/gse-heatmap" },
      { label: "Fuel & Cedi", href: "/trackers/fuel-and-cedi" },
      { label: "Inflation Tracker", href: "/trackers/cpi" },
      { label: "Data Explorer", href: "/explorer" },
      { label: "Data Vault", href: "/data-vault" },
      { label: "Calendar", href: "/calendar" },
      { label: "Cost of Living Tool", href: "/tools/cost-of-living" },
    ],
  },
  {
    heading: "Sections",
    links: [
      { label: "Business", href: "/business" },
      { label: "Politics & Policy", href: "/politics-policy" },
      { label: "Energy & Resources", href: "/energy-resources" },
      { label: "Agriculture", href: "/agriculture" },
      { label: "Companies", href: "/companies" },
      { label: "Deals", href: "/deals" },
      { label: "Technology", href: "/technology" },
      { label: "Crime & Justice", href: "/crime-justice" },
      { label: "Crime Stats", href: "/trackers/crime-justice" },
      { label: "Research", href: "/research" },
      { label: "Opinion & Analysis", href: "/opinion-analysis" },
      { label: "Financial Literacy", href: "/financial-literacy" },
      { label: "World", href: "/world" },
    ],
  },
];

export function EditorialHeader() {
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMoreOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <header className="ed-masthead" role="banner">
      <a href="#intelligence-main" className="ed-skip-link">
        Skip to content
      </a>
      <div className="ed-masthead-inner">
        <Link href="/" className="ed-logo" aria-label="StatsGH home">
          <img src={statsghLogo} alt="StatsGH" width={40} height={25} className="ed-logo-img" />
          <span className="ed-logo-wordmark">StatsGH</span>
        </Link>

        <nav className="ed-desktop-nav" aria-label="Primary">
          {PRIMARY_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={item.active ? "ed-nav-link ed-nav-link-active" : "ed-nav-link"}
              aria-current={item.active ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}

          <div className="ed-more-wrap" ref={moreRef}>
            <button
              type="button"
              className="ed-nav-link ed-more-btn"
              aria-expanded={moreOpen}
              aria-haspopup="true"
              onClick={() => setMoreOpen((v) => !v)}
            >
              More
              <ChevronDown size={13} aria-hidden="true" className={moreOpen ? "ed-chev-open" : ""} />
            </button>

            {moreOpen && (
              <div className="ed-more-menu" role="region" aria-label="More sections">
                {MORE_GROUPS.map((group) => (
                  <div key={group.heading} className="ed-more-col">
                    <div className="ed-more-heading">{group.heading}</div>
                    <ul className="ed-more-list">
                      {group.links.map((l) => (
                        <li key={l.href}>
                          <Link
                            href={l.href}
                            className="ed-more-link"
                            onClick={() => setMoreOpen(false)}
                          >
                            {l.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="ed-masthead-actions">
          <Link href="/search" className="ed-icon-link" aria-label="Search StatsGH">
            <Search size={16} aria-hidden="true" />
            <span className="ed-action-label">Search</span>
          </Link>
          <Link href="/newsletter" className="ed-subscribe-link">
            Subscribe
          </Link>
          <button
            type="button"
            className="ed-mobile-menu-btn"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
            <span>Menu</span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="ed-mobile-drawer" aria-label="Mobile navigation">
          <div className="ed-mobile-drawer-inner">
            <div className="ed-mobile-group">
              <div className="ed-more-heading">Main</div>
              <ul className="ed-mobile-list">
                {PRIMARY_NAV.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={item.active ? "ed-mobile-link ed-mobile-link-active" : "ed-mobile-link"}
                      aria-current={item.active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href="/newsletter"
                    className="ed-mobile-link"
                    onClick={() => setMobileOpen(false)}
                  >
                    Subscribe
                  </Link>
                </li>
              </ul>
            </div>

            {MORE_GROUPS.map((group) => (
              <div key={group.heading} className="ed-mobile-group">
                <div className="ed-more-heading">{group.heading}</div>
                <ul className="ed-mobile-list ed-mobile-list-2col">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="ed-mobile-link"
                        onClick={() => setMobileOpen(false)}
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
