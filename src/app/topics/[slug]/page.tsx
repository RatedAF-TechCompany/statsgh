export const dynamic = "force-dynamic"; // personalised/live page: render per request
import type { Metadata } from "next";
import { createReadOnlyServerClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import TopicDashboard from "@/views/TopicDashboard";

interface TopicPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: TopicPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = createReadOnlyServerClient();

  const { data: topic, error: topicError } = await supabase
    .from("data_topics")
    .select("name, description, slug")
    .eq("slug", slug)
    .maybeSingle();
  if (topicError) throw topicError; // database error: 5xx, never a noindex "not found" shell

  if (!topic) {
    return {
      title: "Topic not found | StatsGH",
      robots: { index: false, follow: true },
    };
  }

  const canonicalUrl = `https://www.statsgh.com/topics/${topic.slug}`;
  const description =
    topic.description ||
    `Explore Ghana's ${topic.name.toLowerCase()} data, indicators, and related coverage from StatsGH.`;

  return {
    title: `${topic.name} — Ghana Data | StatsGH`,
    description,
    alternates: { canonical: canonicalUrl , types: { "application/rss+xml": [{ url: "https://www.statsgh.com/feed.xml", title: "StatsGH" }] } },
    openGraph: {
      type: "website",
      title: `${topic.name} — Ghana Data | StatsGH`,
      description,
      url: canonicalUrl,
      siteName: "StatsGH",
    },
    twitter: {
      card: "summary_large_image",
      site: "@StatsGH",
      title: `${topic.name} — Ghana Data | StatsGH`,
      description,
    },
  };
}

// Unknown topic slugs are a real 404 (Search Console counted the old 200 + noindex shell as Soft 404).
export default async function TopicPage({ params }: TopicPageProps) {
  const { slug } = await params;
  const { data: topic, error: topicError } = await createReadOnlyServerClient().from("data_topics").select("slug").eq("slug", slug).maybeSingle();
  if (topicError) throw topicError; // database error: 5xx, not a 404
  if (!topic) notFound();
  return <TopicDashboard />;
}
