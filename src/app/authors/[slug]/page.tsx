export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/pageMeta";
import { createReadOnlyServerClient } from "@/lib/supabase/server";
import { PageShell, ShareBar } from "@/components/vault/VaultBits";
import { fmtDate } from "@/lib/reports";
import { TextBlocks } from "@/components/TextBlocks";
import { AUTHORS, type AuthorProfile } from "@/lib/authorProfiles";

type P = { params: Promise<{ slug: string }> };

// Bios may carry light Markdown and paragraph breaks (rendered by TextBlocks); metadata and JSON-LD get plain text.
const plainBio = (bio?: string | null) => (bio || "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const load = (slug: string): AuthorProfile | null => AUTHORS[slug] ?? null;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const a = load((await params).slug);
  if (!a) return { title: "Author not found | StatsGH", robots: { index: false } };
  const m = pageMeta(`/authors/${a.slug}`, `${a.display_name}${a.role ? `, ${a.role}` : ""}`, (plainBio(a.bio) || `Stories by ${a.display_name} on StatsGH.`).slice(0, 158));
  if (a.image) { const img = `https://www.statsgh.com${a.image}`; m.openGraph = { ...m.openGraph, images: [{ url: img, alt: a.display_name }] }; m.twitter = { ...m.twitter, card: "summary", images: [img] }; }
  return m;
}

export default async function AuthorPage({ params }: P) {
  const a = load((await params).slug);
  if (!a) notFound();
  const sb = createReadOnlyServerClient();
  const names = Array.from(new Set([a.display_name, ...(a.byline_aliases || [])]));
  const { data: arts } = await sb
    .from("articles")
    .select("title, slug, category_slug, published_at, summary")
    .eq("is_published", true)
    .in("author_name", names)
    .order("published_at", { ascending: false })
    .limit(50);

  const url = `https://www.statsgh.com/authors/${a.slug}`;
  const ld = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": "Person",
      "@id": `${url}#person`,
      name: a.display_name,
      url,
      jobTitle: a.role || undefined,
      image: a.image ? `https://www.statsgh.com${a.image}` : undefined,
      sameAs: a.linkedin ? [a.linkedin] : undefined,
      description: plainBio(a.bio) || undefined,
      knowsAbout: a.expertise?.length ? a.expertise : undefined,
      worksFor: { "@type": "NewsMediaOrganization", "@id": "https://www.statsgh.com/#organization", name: "StatsGH", url: "https://www.statsgh.com" },
    },
  };
  const showStories = !a.hideEmptyStories || (arts && arts.length > 0);
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <p className="font-ui text-xs mb-2"><Link href="/about/team" className="text-[#E3120B]">← Our team</Link></p>
      {a.image && <img src={a.image} alt={`${a.display_name}, ${a.role || "StatsGH"}`} width={160} height={200} className="no-treat w-[140px] h-[175px] sm:w-[160px] sm:h-[200px] object-cover rounded-lg mb-3" />}
      <h1 className="font-headline text-[34px] text-[#121212]">{a.display_name}</h1>
      {a.role && <p className="font-ui text-sm uppercase tracking-wide text-[#E3120B]">{a.role}</p>}
      {a.linkedin && (
        <p className="font-ui text-sm mt-2">
          <a href={a.linkedin} target="_blank" rel="noopener noreferrer me" className="text-[#E3120B] underline hover:opacity-80">
            LinkedIn profile ↗
          </a>
        </p>
      )}
      {a.bio && <TextBlocks text={a.bio} className="font-serif text-[18px] leading-[1.6] text-[#121212] mt-3 max-w-[760px]" />}
      {a.expertise?.length > 0 && <p className="font-ui text-sm text-[#5B5B5B] mt-3"><span className="font-semibold">Areas:</span> {a.expertise.join(" · ")}</p>}
      <div className="my-4"><ShareBar url={url} title={`${a.display_name} on StatsGH`} /></div>
      {showStories && <section className="mt-6">
        <h2 className="kicker mb-2">Stories</h2>
        {!arts?.length ? <p className="font-ui text-sm text-[#5B5B5B]">No published stories carry this byline yet.</p> : (
          <ul className="divide-y divide-[#EEE]">{arts.map((x) => (
            <li key={x.slug} className="py-3">
              <Link href={`/${x.category_slug}/${x.slug}`} className="font-headline text-[18px] text-[#121212] hover:text-[#E3120B]">{x.title}</Link>
              <p className="font-ui text-xs text-[#5B5B5B] mt-0.5">{fmtDate(x.published_at)}</p>
            </li>))}</ul>
        )}
      </section>}
    </PageShell>
  );
}
