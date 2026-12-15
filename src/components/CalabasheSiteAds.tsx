"use client";
// Site-wide Calabashe slots, mounted once inside Footer: 728x90 leaderboard above the footer (desktop/tablet) and a
// dismissible 320x50 strip fixed to the foot of the screen on mobile. Skipped on crime and justice stories.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CALABASHE_ADS, VARIANTS, bannerAlt, bannerHref, bannerSrc, type AdVariant } from "@/lib/calabashe-ads";
import { CalabasheBanner } from "@/components/CalabasheBanner";

function skip(pathname: string | null) {
  const first = (pathname || "").split("/")[1] || "";
  const isArticle = (pathname || "").split("/").filter(Boolean).length >= 2;
  return isArticle && (CALABASHE_ADS.excludeArticleSections as readonly string[]).includes(first);
}

export function CalabasheFooterLeaderboard() {
  const pathname = usePathname();
  if (skip(pathname)) return null;
  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-6 hidden md:block">
      <CalabasheBanner desktop="728x90" placement="footerLeaderboard" />
    </div>
  );
}

export function CalabasheMobileSticky() {
  const pathname = usePathname();
  const [variant, setVariant] = useState<AdVariant | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let dismissed = false;
    try { dismissed = sessionStorage.getItem("calabashe-strip-dismissed") === "1"; } catch { /* storage blocked: show the strip */ }
    if (!dismissed && !window.matchMedia("(min-width: 768px)").matches) {
      setVariant(VARIANTS[Math.floor(Math.random() * VARIANTS.length)]);
      setOpen(true);
    }
  }, []);
  if (!CALABASHE_ADS.enabled || !CALABASHE_ADS.placements.mobileSticky || !open || !variant || skip(pathname)) return null;
  const { src, srcSet } = bannerSrc("320x50", variant);
  return (
    <>
      <div className="md:hidden" style={{ height: 62 }} aria-hidden="true" />
      <aside
        className="calabashe-ad md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#D9D9D9] bg-white"
        aria-label="Advertisement"
        data-house-ad="calabashe-sticky"
        data-placement="mobileSticky"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="relative mx-auto" style={{ width: 320, maxWidth: "100%", height: 50 }}>
          <a href={bannerHref("320x50", variant)} target="_blank" rel="noopener sponsored" aria-label={`Advertisement: ${bannerAlt("320x50", variant)} (opens in a new tab)`} className="block">
            <img src={src} srcSet={srcSet} width={320} height={50} decoding="async" alt={bannerAlt("320x50", variant)} style={{ display: "block", width: "100%", height: 50 }} />
          </a>
          <span className="pointer-events-none absolute left-0 top-0 bg-white/80 px-1 font-ui text-[8px] uppercase tracking-wider text-[#5B5B5B]">Ad</span>
        </div>
        <button
          type="button"
          aria-label="Close advertisement"
          onClick={() => { try { sessionStorage.setItem("calabashe-strip-dismissed", "1"); } catch { /* storage blocked: hide for this view only */ } setOpen(false); }}
          className="absolute -top-6 right-2 flex h-6 items-center gap-1 rounded-t border border-b-0 border-[#D9D9D9] bg-white px-2 font-ui text-[11px] leading-none text-[#5B5B5B]"
        >
          Close ×
        </button>
      </aside>
    </>
  );
}
