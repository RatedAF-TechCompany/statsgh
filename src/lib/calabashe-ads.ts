// Calabashe phone-consultation banners (free house ads, no ad network, no third-party scripts).
// Source of truth: Drive doc "README - Calabashe banners for StatsGH" (15 Dec 2026) and banners.json.
// SWITCH OFF: set CALABASHE_ADS.enabled to false (or any single placement flag) and redeploy.
// UTM rules (do not change): utm_content = <size>_<variant>; contextual cards use utm_medium=contextual and utm_content=<page-slug>.

export type AdSize = "300x250" | "728x90" | "320x50" | "160x600";
export type AdVariant = "A" | "B" | "C";

export const CALABASHE_ADS = {
  /** Master switch for every Calabashe placement below (including the 15 Dec homepage flyer). */
  enabled: true,
  placements: {
    homeFeed: true, // in-feed units on the homepage (after Top Stories, Spotlight, and every 2nd section block)
    homeRailSkyscraper: true, // 160x600 under the data rail (desktop)
    homeRailFlyer: true, // portrait flyer in the right rail (merged in PR #29)
    sectionFeed: true, // section/category listing pages: after the lead and every 6th story
    articleInline: true, // 300x250 after the 3rd paragraph of an article
    articleContextual: true, // text card on health-data articles (README rule)
    footerLeaderboard: true, // 728x90 above the footer (desktop/tablet)
    mobileSticky: true, // 320x50 dismissible strip at the foot of the screen (mobile)
  },
  /** No Calabashe ads inside crime and justice stories (house taste rule; remove to allow). */
  excludeArticleSections: ["crime-justice"],
} as const;

export const VARIANTS: AdVariant[] = ["A", "B", "C"];
export const HEADLINES: Record<AdVariant, string> = {
  A: "Speak to a doctor today.",
  B: "A doctor calls you back.",
  C: "Health question? Ask a doctor.",
};
export const SIZE_PX: Record<AdSize, { w: number; h: number }> = {
  "300x250": { w: 300, h: 250 },
  "728x90": { w: 728, h: 90 },
  "320x50": { w: 320, h: 50 },
  "160x600": { w: 160, h: 600 },
};

const BOOK = "https://calabashe.com/book";

export function bannerHref(size: AdSize, v: AdVariant): string {
  return `${BOOK}?utm_source=statsgh&utm_medium=banner&utm_campaign=phone_consult&utm_content=${size}_${v.toLowerCase()}`;
}
export function contextualHref(pageSlug: string): string {
  return `${BOOK}?utm_source=statsgh&utm_medium=contextual&utm_campaign=phone_consult&utm_content=${encodeURIComponent(pageSlug)}`;
}
export function bannerAlt(size: AdSize, v: AdVariant): string {
  const line = size === "320x50" && v === "C" ? "Ask a doctor by phone" : HEADLINES[v];
  return `Calabashe: ${line} Phone consultation with a doctor, GHS 50. Book at calabashe.com/book`;
}
export function bannerSrc(size: AdSize, v: AdVariant): { src: string; srcSet: string } {
  const base = `/ads/calabashe/statsgh_banner_${size}_${v}`;
  return { src: `${base}.png`, srcSet: `${base}.png 1x, ${base}@2x.png 2x` };
}
export const CONTEXTUAL_COPY = "Behind every number is a person. Questions about your own health? Speak to a doctor. GHS 50.";

const HEALTH_RE = /\b(health|hospitals?|nhis|doctors?|clinics?|patients?|medical|medicine|disease|malaria|cholera|nurses?|maternal|mortality|vaccin\w*)\b/i;
/** True for health-data pages (checked on category/section slug, title and tags). */
export function isHealthPage(parts: Array<string | string[] | null | undefined>): boolean {
  return parts.some((p) => (Array.isArray(p) ? p.join(" ") : p || "").replace(/-/g, " ").match(HEALTH_RE));
}
export function articleExcluded(sectionOrCategory: Array<string | null | undefined>): boolean {
  return sectionOrCategory.some((s) => !!s && (CALABASHE_ADS.excludeArticleSections as readonly string[]).includes(s));
}

/** Split article HTML after its 3rd closing paragraph; tail is "" when the body is shorter. */
export function splitAfterParagraph(html: string, n = 3): [string, string] {
  if (!html) return [html, ""];
  let idx = -1;
  for (let i = 0; i < n; i++) {
    idx = html.indexOf("</p>", idx + 1);
    if (idx < 0) return [html, ""];
  }
  const at = idx + 4;
  return [html.slice(0, at), html.slice(at)];
}
