import { CALABASHE_ADS } from "@/lib/calabashe-ads";
// Calabashe telemedicine flyer (house ad, no ad network). Portrait 4:5, served as webp at 300w/600w.
// Height is reserved via width/height + aspect-ratio so there is no layout shift; below the fold, so lazy-loaded.
const HREF =
  "https://calabashe.com/book?utm_source=statsgh&utm_medium=banner&utm_campaign=telemedicine";
const ALT = "Calabashe: book a doctor online (phone appointments)";
const LABEL =
  "Advertisement: book a phone appointment with a doctor on Calabashe (opens in a new tab)";

export default function CalabasheFlyerAd({ className = "" }: { className?: string }) {
  if (!CALABASHE_ADS.enabled || !CALABASHE_ADS.placements.homeRailFlyer) return null;
  return (
    <aside
      className={`calabashe-flyer-ad not-prose my-6 ${className}`}
      aria-label="Advertisement"
      data-house-ad="calabashe-book"
    >
      <p className="mb-1 text-center font-ui text-[10px] uppercase tracking-widest text-[#5B5B5B]">
        Advertisement
      </p>
      <a
        href={HREF}
        target="_blank"
        rel="sponsored noopener"
        aria-label={LABEL}
        title="Book a time with a Calabashe doctor"
        className="mx-auto block w-full max-w-[300px]"
      >
        <img
          src="/ads/calabashe-book-300x375.webp"
          srcSet="/ads/calabashe-book-300x375.webp 300w, /ads/calabashe-book-600x750.webp 600w"
          sizes="300px"
          width={300}
          height={375}
          loading="lazy"
          decoding="async"
          alt={ALT}
          style={{ display: "block", width: "100%", height: "auto", aspectRatio: "300 / 375", margin: 0 }}
        />
      </a>
    </aside>
  );
}
