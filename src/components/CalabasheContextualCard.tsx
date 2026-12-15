// Text card for StatsGH health-data pages (README rule): copy and UTM exactly as instructed. utm_content = page slug.
import { CALABASHE_ADS, CONTEXTUAL_COPY, contextualHref } from "@/lib/calabashe-ads";

export function CalabasheContextualCard({ pageSlug }: { pageSlug: string }) {
  if (!CALABASHE_ADS.enabled || !CALABASHE_ADS.placements.articleContextual) return null;
  return (
    <aside className="calabashe-ad not-prose my-8 border-y border-[#D9D9D9] py-4" aria-label="Advertisement" data-house-ad="calabashe-contextual">
      <p className="mb-2 font-ui text-[10px] uppercase tracking-widest text-[#5B5B5B]">Advertisement · Calabashe</p>
      <a
        href={contextualHref(pageSlug)}
        target="_blank"
        rel="noopener sponsored"
        className="block font-serif text-[17px] leading-snug text-[#121212] hover:text-[#E3120B]"
      >
        {CONTEXTUAL_COPY} <span className="font-ui text-[13px] font-semibold text-[#1F4D0F]">calabashe.com/book →</span>
      </a>
    </aside>
  );
}

export default CalabasheContextualCard;
