export const revalidate = 600;
import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/pageMeta";
import { PageShell } from "@/components/vault/VaultBits";
import { AUTHORS } from "@/lib/authorProfiles";

export const metadata: Metadata = pageMeta(
  "/authors",
  "Authors",
  "The StatsGH editors behind our data-driven reporting on Ghana's economy, markets and public finance."
);

export default async function AuthorsIndex() {
  const authors = [AUTHORS["hawa-kokonu"], AUTHORS["zebrilla-najib"]];
  const ld = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "StatsGH authors",
    url: "https://www.statsgh.com/authors",
    hasPart: authors.map((a) => ({
      "@type": "Person",
      name: a.display_name,
      jobTitle: a.role,
      url: `https://www.statsgh.com/authors/${a.slug}`,
    })),
  };
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <h1 className="font-headline text-[34px] text-[#121212]">Authors</h1>
      <p className="font-serif text-[18px] leading-[1.6] text-[#121212] mt-3 max-w-[760px]">
        StatsGH reporting is produced and edited by the people below. Read about how we work in our{" "}
        <Link href="/editorial-standards" className="text-[#E3120B] underline">editorial standards</Link>.
      </p>
      <ul className="mt-6 divide-y divide-[#E5E5E5]">
        {authors.map((a) => {
          const summary = a.bio.replace(/\s+/g, " ").trim();
          return (
            <li key={a.slug} className="py-4">
              <Link href={`/authors/${a.slug}`} className="font-headline text-xl text-[#121212] hover:text-[#E3120B]">{a.display_name}</Link>
              {a.role && <p className="font-ui text-xs uppercase tracking-wide text-[#E3120B] mt-1">{a.role}</p>}
              {summary && <p className="font-serif text-[16px] text-[#3A3A3A] mt-1 max-w-[760px]">{summary.length > 220 ? `${summary.slice(0, 217)}...` : summary}</p>}
            </li>
          );
        })}
      </ul>
    </PageShell>
  );
}
