"use client";
import { Fragment } from "react";
import { CalabasheBanner } from "@/components/CalabasheBanner";
import { CalabasheContextualCard } from "@/components/CalabasheContextualCard";
import { isHealthPage } from "@/lib/calabashe-ads";
import { HeroSlot, CompactFigure, isOgCardUrl, TreatedImg } from "@/components/SiteTile";
import { FollowButton } from "@/components/FollowButton";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";
import { Skeleton } from "@/components/ui/skeleton";
import { useState } from "react";
import { CATEGORY_MAPPING, getCategoryPageLabel, getSectionLabel } from "@/lib/navigation";
import { getCategoriesForSection, SECTION_INTROS } from "@/lib/sectionMapping";
import { fetchSectionArticles } from "@/lib/sectionArticles";
import { Button } from "@/components/ui/button";
import { usePageMeta } from "@/hooks/usePageMeta";
import NotFound from "./NotFound";

const ARTICLES_PER_PAGE = 20;

const getTimeAgo = (publishedAt: string | null) => {
  if (!publishedAt) return "";
  const now = new Date();
  const published = new Date(publishedAt);
  const minutesAgo = Math.floor((now.getTime() - published.getTime()) / (1000 * 60));
  if (minutesAgo < 60) return `${minutesAgo}m ago`;
  const hoursAgo = Math.floor(minutesAgo / 60);
  if (hoursAgo < 24) return `${hoursAgo}h ago`;
  return published.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

const Meta = ({ author, publishedAt, className }: { author?: string | null; publishedAt: string | null; className: string }) => (
  <span className={`font-ui text-xs text-[#5B5B5B] block ${className}`}>
    {author ? <>By {author}{publishedAt ? " · " : ""}</> : null}
    {publishedAt && <time dateTime={publishedAt} suppressHydrationWarning>{getTimeAgo(publishedAt)}</time>}
  </span>
);

const Category = ({ initialArticles }: { initialArticles?: any[] } = {}) => {
  const { categorySlug, slug } = useParams();
  const location = useLocation();
  const pathSegments = location.pathname.split("/").filter(Boolean);
  const fallbackSlug = pathSegments[0] === "category" ? pathSegments[1] : pathSegments[0];
  const categoryParam = categorySlug || slug || fallbackSlug;
  const [currentPage, setCurrentPage] = useState(1);

  const categorySlugs = categoryParam ? getCategoriesForSection(categoryParam) : [];

  const { data: articlesData, isLoading } = useQuery({
    queryKey: ["category-articles", categoryParam, currentPage],
    queryFn: async () => {
      const from = (currentPage - 1) * ARTICLES_PER_PAGE;
      const { rows } = await fetchSectionArticles(supabase, categoryParam!, from, from + ARTICLES_PER_PAGE - 1);
      return rows;
    },
    // Page 1 arrives prerendered from the server so crawlers and first paint see real stories.
    initialData: currentPage === 1 && initialArticles ? initialArticles : undefined,
    enabled: categorySlugs.length > 0,
  });

  const articles = articlesData || [];
  const hasNextPage = articles.length === ARTICLES_PER_PAGE;
  const categoryLabel = categoryParam
    ? CATEGORY_MAPPING[categoryParam as keyof typeof CATEGORY_MAPPING] || getSectionLabel(categoryParam)
    : "";

  const leadArticle = articles[0];
  const restArticles = articles.slice(1);

  const isUnknownSection = !!categoryParam && categorySlugs.length === 0;

  // Must match the server metadata in app/[categorySlug]/page.tsx, otherwise the rendered
  // page gives sub-categories their parent's title (duplicate titles in Google).
  const pageLabel = categoryParam ? getCategoryPageLabel(categoryParam) : "";
  usePageMeta({
    title: isUnknownSection
      ? "Page not found | StatsGH"
      : pageLabel
        ? `${pageLabel} | StatsGH`
        : "StatsGH",
    description: pageLabel && !isUnknownSection
      ? `Latest ${pageLabel} news and data from StatsGH — Ghana's data journalism platform.`
      : undefined,
    ogType: "website",
    robots: isUnknownSection ? "noindex, follow" : undefined,
  });

  if (isUnknownSection) {
    return <NotFound />;
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF]">
      <Header />

      <main className="max-w-[1280px] mx-auto px-4 md:px-6 py-8">
        {/* Section title */}
        <div className="border-b border-[#E3120B] pb-3 mb-8">
          <h1 className="section-label text-base">{categoryLabel}</h1>
          <div className="mt-2"><FollowButton type="topic" targetKey={String(categoryParam || categoryLabel)} label={String(categoryLabel)} /></div>
          {categoryParam && SECTION_INTROS[categoryParam] && (
            <p className="font-serif text-[15px] text-[#5B5B5B] mt-2 max-w-3xl leading-relaxed">
              {SECTION_INTROS[categoryParam]}
              {categoryParam === "crime-justice" && (
                <> <a href="/trackers/crime-justice" className="font-ui text-[12px] text-[#E3120B] hover:underline whitespace-nowrap">Crime &amp; justice statistics tracker</a> · <a href="/feeds/crime-justice.xml" className="font-ui text-[12px] text-[#E3120B] hover:underline whitespace-nowrap">RSS feed</a></>
              )}
            </p>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-6">
            <Skeleton className="h-10 w-3/4 skeleton-ft" />
            <Skeleton className="h-6 w-full skeleton-ft" />
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-16 w-full skeleton-ft" />
            ))}
          </div>
        ) : articles.length > 0 ? (
          <>
            {/* Lead article */}
            {leadArticle && (
              <article className="relative pb-8 border-b border-[#D9D9D9] mb-6 group">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    {(leadArticle as any).tags?.includes("Ghana Research Watch") && <span className="section-label block mb-2">Ghana Research Watch</span>}
                    <h2 className="font-headline text-[28px] md:text-[34px] font-bold leading-[1.15] text-[#121212] group-hover:text-[#E3120B] transition-colors">
                      <Link
                        to={`/${leadArticle.category_slug}/${leadArticle.slug}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {leadArticle.title}
                      </Link>
                    </h2>
                    {leadArticle.summary && (
                      <p className="font-serif text-[15px] text-[#5B5B5B] mt-3 leading-relaxed line-clamp-3">
                        {leadArticle.summary}
                      </p>
                    )}
                    {leadArticle.published_at && (
                      <span className="font-ui text-xs text-[#5B5B5B] mt-3 block">
                        {getTimeAgo(leadArticle.published_at)}
                      </span>
                    )}
                  </div>
                  <HeroSlot article={leadArticle as any} wrapClass="w-full aspect-[4/3]" alt={leadArticle.title} size="lg" eager />
                </div>
              </article>
            )}
            <CalabasheBanner placement="sectionFeed" mobile="300x250" desktop="728x90" />
            {isHealthPage([categoryParam, String(categoryLabel)]) && <CalabasheContextualCard pageSlug={String(categoryParam || categorySlug || "health")} />}

            {/* Rest of articles */}
            <div className="space-y-0">
              {restArticles.map((article, idx) => (
                <Fragment key={article.id}>
                <article
                  className="relative py-4 border-b border-[#D9D9D9] group flex gap-4"
                >
                  <div className="flex-1 min-w-0">
                    {(article as any).tags?.includes("Ghana Research Watch") && <span className="section-label block mb-1">Ghana Research Watch</span>}
                    <h3 className="font-headline text-lg font-semibold leading-snug text-[#121212] group-hover:text-[#E3120B] transition-colors">
                      <Link
                        to={`/${article.category_slug}/${article.slug}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {article.title}
                      </Link>
                    </h3>
                    {article.summary && (
                      <p className="font-serif text-sm text-[#5B5B5B] mt-1 line-clamp-1">
                        {article.summary}
                      </p>
                    )}
                    {article.published_at && (
                      <span className="font-ui text-xs text-[#5B5B5B] mt-1 block">
                        {getTimeAgo(article.published_at)}
                      </span>
                    )}
                  </div>
                  {isOgCardUrl(article.hero_image_url) ? (
                    <CompactFigure article={article as any} />
                  ) : article.hero_image_url && (
                    <div className="w-20 h-20 flex-shrink-0">
                      <TreatedImg article={article as any} src={article.hero_image_url} />
                    </div>
                  )}
                </article>
                {(idx + 1) % 6 === 0 && idx + 1 < restArticles.length && (
                  <CalabasheBanner placement="sectionFeed" mobile="300x250" desktop="728x90" />
                )}
                </Fragment>
              ))}
            </div>

            {/* Pagination */}
            {(currentPage > 1 || hasNextPage) && (
              <div className="py-8 flex justify-center gap-3">
                {currentPage > 1 && (
                  <Button
                    variant="outline"
                    className="font-ui border-[#D9D9D9] text-[#121212] hover:bg-[#D9D9D9]"
                    onClick={() => { setCurrentPage(currentPage - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  >
                    Previous
                  </Button>
                )}
                {hasNextPage && (
                  <Button
                    variant="outline"
                    className="font-ui border-[#D9D9D9] text-[#121212] hover:bg-[#D9D9D9]"
                    onClick={() => { setCurrentPage(currentPage + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  >
                    Next
                  </Button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="text-center py-12 text-[#5B5B5B] font-ui text-sm">
            No articles found in this section.
          </p>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default Category;
