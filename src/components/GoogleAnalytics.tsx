"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { GA_ID } from "@/lib/ga";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * App Router client navigations do not reload the document, so the initial
 * gtag config does not fire again. This listener sends a page_view on every
 * pathname/search change, including the first load (send_page_view is off
 * in the layout config script to avoid a double count).
 */
function GaRouteListener() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!GA_ID) return;

    const query = searchParams?.toString();
    const pagePath = pathname + (query ? `?${query}` : "");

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
