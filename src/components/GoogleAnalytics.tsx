"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { GA_ID } from "@/lib/ga";
import { isAutomatedBrowser } from "@/lib/botUserAgent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function loadGa() {
  if (!GA_ID || typeof window === "undefined") return;
  if (isAutomatedBrowser()) return;
  if (typeof window.gtag === "function") return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, { send_page_view: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
  document.head.appendChild(s);
}

/**
 * App Router client navigations do not reload the document, so the initial
 * gtag config does not fire again. This listener sends a page_view on every
 * pathname/search change, including the first load (send_page_view is off
 * to avoid a double count).
 *
 * Known bots and headless browsers do not load the tag, so they are left out
 * of GA reports. The page itself is still served to them.
 */
function GaRouteListener() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!GA_ID) return;
    if (isAutomatedBrowser()) return;
    loadGa();

    const query = searchParams?.toString();
    const pagePath = pathname + (query ? "?" + query : "");

    const send = () => {
      if (typeof window.gtag !== "function") return false;
      window.gtag("event", "page_view", {
        page_path: pagePath,
        page_location: window.location.origin + pagePath,
        page_title: document.title,
      });
      return true;
    };

    if (send()) return;

    const interval = window.setInterval(() => {
      if (send()) window.clearInterval(interval);
    }, 100);
    const timeout = window.setTimeout(() => window.clearInterval(interval), 5000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [pathname, searchParams]);

  return null;
}

/** Records App Router route changes. Renders nothing if NEXT_PUBLIC_GA_ID is unset. */
export function GoogleAnalytics() {
  if (!GA_ID) return null;
  return (
    <Suspense fallback={null}>
      <GaRouteListener />
    </Suspense>
  );
}
