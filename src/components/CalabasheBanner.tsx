"use client";
// Calabashe phone-consultation banner. One component, rotates the A/B/C headlines evenly at random per page view.
// The slot's box is reserved on the server (fixed aspect ratio), and the image is added after mount, so there is no layout
// shift and no variant is cached into the page. Free house ad: no ad scripts. Switch off in src/lib/calabashe-ads.ts.
import { useEffect, useState } from "react";
import {
  CALABASHE_ADS, SIZE_PX, VARIANTS, bannerAlt, bannerHref, bannerSrc,
  type AdSize, type AdVariant,
} from "@/lib/calabashe-ads";

type Props = {
  /** Size shown at md (768px) and up; null hides the slot there. */
  desktop?: AdSize | null;
  /** Size shown below md; null hides the slot there. */
  mobile?: AdSize | null;
  placement: keyof typeof CALABASHE_ADS.placements;
  className?: string;
  /** Hide the "Advertisement" label (used by the sticky strip, which draws its own). */
  noLabel?: boolean;
};

function Box({ size, variant, noLabel }: { size: AdSize; variant: AdVariant | null; noLabel?: boolean }) {
  const { w, h } = SIZE_PX[size];
  const href = variant ? bannerHref(size, variant) : undefined;
  const { src, srcSet } = bannerSrc(size, variant || "A");
  return (
    <div className="mx-auto" style={{ width: "100%", maxWidth: w }}>
      {!noLabel && (
        <p className="mb-1 text-center font-ui text-[10px] uppercase tracking-widest text-[#5B5B5B]">Advertisement</p>
      )}
      <div style={{ width: "100%", aspectRatio: `${w} / ${h}`, background: variant ? undefined : "#F7F7F5" }}>
        {variant && (
          <a
            href={href}
            target="_blank"
            rel="noopener sponsored"
            aria-label={`Advertisement: ${bannerAlt(size, variant)} (opens in a new tab)`}
            className="block"
          >
            <img src={src} srcSet={srcSet} width={w} height={h} loading="lazy" decoding="async" alt={bannerAlt(size, variant)} style={{ display: "block", width: "100%", height: "auto", aspectRatio: `${w} / ${h}` }} />
          </a>
        )}
      </div>
    </div>
  );
}

export function CalabasheBanner({ desktop = null, mobile = null, placement, className = "", noLabel }: Props) {
  const [state, setState] = useState<{ variant: AdVariant; isDesktop: boolean } | null>(null);
  useEffect(() => {
    const variant = VARIANTS[Math.floor(Math.random() * VARIANTS.length)];
    setState({ variant, isDesktop: window.matchMedia("(min-width: 768px)").matches });
  }, []);
  if (!CALABASHE_ADS.enabled || !CALABASHE_ADS.placements[placement]) return null;
  return (
    <aside
      className={`calabashe-ad not-prose my-6 ${className}`}
      aria-label="Advertisement"
      data-house-ad="calabashe"
      data-placement={placement}
    >
      {mobile && (
        <div className="md:hidden">
          <Box size={mobile} variant={state && !state.isDesktop ? state.variant : null} noLabel={noLabel} />
        </div>
      )}
      {desktop && (
        <div className="hidden md:block">
          <Box size={desktop} variant={state && state.isDesktop ? state.variant : null} noLabel={noLabel} />
        </div>
      )}
    </aside>
  );
}

export default CalabasheBanner;
