// Bylines (Zeb, 29 Dec 2026): the only public authors on StatsGH are Zebrilla Najib and Hawa Kokonu.
// Every other or unknown byline renders as Zebrilla Najib so retired names and internal labels never leak.
export type Byline = { name: string; slug: string; role: string; org?: boolean };

export const DEFAULT_BYLINE: Byline = {
  name: "Zebrilla Najib",
  slug: "zebrilla-najib",
  role: "Founder and Research Editor",
};

export const RESEARCH_BYLINE: Byline = DEFAULT_BYLINE;

export const CHIEF_EDITOR_BYLINE: Byline = {
  name: "Hawa Kokonu",
  slug: "hawa-kokonu",
  role: "Chief Editor",
};

const BY_NAME = new Map<string, Byline>(
  [DEFAULT_BYLINE, CHIEF_EDITOR_BYLINE].map((b) => [b.name.toLowerCase(), b]),
);

/** Byline for an article's author_name. Any retired, unknown or empty name falls back to Zebrilla Najib. */
export function bylineFor(authorName: string | null | undefined): Byline {
  return BY_NAME.get((authorName || "").trim().toLowerCase()) ?? DEFAULT_BYLINE;
}

// Author profiles that render their own page. Every other /authors/<slug> 301s to
// /authors/zebrilla-najib (worker-entry.ts), so only these may appear in the sitemap.
export const PUBLIC_AUTHOR_SLUGS = ["hawa-kokonu", "zebrilla-najib"] as const;
export const DEFAULT_AUTHOR_SLUG = DEFAULT_BYLINE.slug;
