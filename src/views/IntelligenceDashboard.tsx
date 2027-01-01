"use client";

import { useEffect } from "react";
import Script from "next/script";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";

declare global {
  interface Window {
    StatsGHBootDashboard?: () => void;
    echarts?: unknown;
  }
}

export default function IntelligenceDashboard() {
  useEffect(() => {
    // Load dashboard stylesheet once
    const linkId = "sgh-intelligence-css";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "/intelligence/assets/dashboard.css";
      document.head.appendChild(link);
    }

    // Boot if scripts are already loaded (e.g. client-side navigation)
    if (window.echarts && window.StatsGHBootDashboard) {
      window.StatsGHBootDashboard();
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <div
        id="statsgh-dashboard"
        className="sgh-dash-root flex-1"
        data-base-url="/intelligence/data"
        data-logo-url="/statsgh-logo.png"
        data-standalone="false"
      >
        <div className="py-16 text-center text-sm text-muted-foreground font-ui">
          Loading StatsGH Intelligence Dashboard…
        </div>
      </div>
      <Footer />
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
        src="/intelligence/assets/dashboard.js"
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
