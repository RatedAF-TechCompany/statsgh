"use client";
import { TextBlocks } from "@/components/TextBlocks";
import { CalabasheBanner } from "@/components/CalabasheBanner";
import { CalabasheContextualCard } from "@/components/CalabasheContextualCard";
import { CALABASHE_ADS, articleExcluded, isHealthPage, splitAfterParagraph } from "@/lib/calabashe-ads";

import { heroCreditLabel, isOgCardUrl, KeyFigureTile, TreatedImg } from "@/components/SiteTile";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Bookmark, Share2, TrendingUp, Database, ExternalLink } from "lucide-react";
import { ReadingTime } from "@/components/ReadingTime";
import { toast } from "@/lib/lazyToast";
import { useEffect } from "react";
import { sanitizeArticleHtml, highlightNumbersInHtml } from "@/lib/safe-html";
import dynamic from "next/dynamic";
// Below the fold and interactive only: load the comments code after hydration (mobile LCP, 15 Nov 2026).
const CommentSection = dynamic(() => import("@/components/CommentSection").then((m) => m.CommentSection), { ssr: false });
import { RelatedArticles } from "@/components/RelatedArticles";
import { RelatedTracker } from "@/components/RelatedTracker";
import { getSectionLabel } from "@/lib/navigation";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList,
  BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { JournalistByline } from "@/components/JournalistByline";
import { bylineFor, RESEARCH_BYLINE } from "@/lib/authorSlugs";
import { KeyNumbers } from "@/components/KeyNumbers";
import { NumbersBehindStory } from "@/components/NumbersBehindStory";
import { ArticleCorrectionNote } from "@/components/ArticleCorrectionNote";
import { formatArticleBody } from "@/lib/paragraphs";
import { StoryUpdates, PublishedUpdatedLine, type StoryUpdate } from "@/components/StoryUpdates";
import { HowThisWasMade } from "@/components/HowThisWasMade";
import { ArticleShareRow } from "@/components/ArticleShareRow";
import { ArticleShareButtons } from "@/components/ArticleShareButtons";
import { ArticleNewsletterSignup } from "@/components/ArticleNewsletterSignup";

// Highlight standalone numbers/units in the article body. Runs identically on
// server and client (no DOM access) so SSR markup and hydration agree.
function highlightNumbers(html: string) {
  return highlightNumbersInHtml(sanitizeArticleHtml(html));
}

const ArticleContent = ({ article, updates = [] }: { article: any; updates?: StoryUpdate[] }) => {
  // A real photo or illustration (not the auto-generated /og chart card).
  const hasEditorialImage = Boolean(article.hero_image_url) && !isOgCardUrl(article.hero_image_url);
  const byline = bylineFor(article.author_name);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: session } = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session;
    },
  });

  // Track a view once on mount (client-only side effect).
  useEffect(() => {
    if (!article?.id) return;
    supabase.from("article_views").insert({
      article_id: article.id,
      user_agent: navigator.userAgent,
      referrer: document.referrer,
      device_type: /Mobile|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop",
    }).then(() => {});
  }, [article?.id]);

  const { data: linkedIndicators } = useQuery({
    queryKey: ["article-indicators-display", article?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("article_indicators")
        .select(`id, cited_value, cited_date, context_note, indicator:indicators(id, name, slug, unit), geography:geographies(id, name, code)`)
        .eq("article_id", article!.id)
        .order("display_order");
      if (error) throw error;
      return data;
    },
    enabled: !!article?.id,
  });

  const { data: linkedSources } = useQuery({
    queryKey: ["article-sources-display", article?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("article_sources")
        .select(`id, citation_text, source:data_sources(id, name, short_name, website_url)`)
        .eq("article_id", article!.id)
        .order("display_order");
      if (error) throw error;
      return data;
    },
    enabled: !!article?.id,
  });

  const { data: isBookmarked } = useQuery({
    queryKey: ["bookmark", article?.id, session?.user?.id],
    queryFn: async () => {
      if (!session?.user?.id || !article?.id) return false;
      const { data } = await supabase.from("bookmarks").select("id").eq("user_id", session.user.id).eq("article_id", article.id).maybeSingle();
      return !!data;
    },
    enabled: !!session?.user?.id && !!article?.id,
  });

  const toggleBookmark = useMutation({
    mutationFn: async () => {
      if (!session?.user?.id) { navigate("/auth"); return; }
      if (isBookmarked) {
        const { error } = await supabase.from("bookmarks").delete().eq("user_id", session.user.id).eq("article_id", article.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("bookmarks").insert({ user_id: session.user.id, article_id: article.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookmark", article?.id] });
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
      toast.success(isBookmarked ? "Removed from saved" : "Saved article");
    },
  });

  const handleShare = async () => {
    const url = `https://www.statsgh.com/${article?.category_slug}/${article?.slug}`;
    if (navigator.share) {
      try { await navigator.share({ title: article?.title, text: article?.summary, url }); } catch {}
    } else {
      try { await navigator.clipboard.writeText(url); toast.success("Link copied to clipboard"); } catch { toast.error("Failed to copy link"); }
    }
  };

  const bodyWithHighlightedNumbers = highlightNumbers(formatArticleBody(article.body || ""));
  const sectionLabel = getSectionLabel(article.category_slug);

  return (
    <div className="min-h-screen bg-[#FFFFFF]">
      <Header />

      {/* Share bar — fixed on left for desktop */}
      <div className="hidden lg:flex fixed left-4 top-1/3 flex-col gap-3 z-40">
        <button
          onClick={handleShare}
          className="w-10 h-10 flex items-center justify-center border border-[#D9D9D9] bg-[#FFFFFF] hover:bg-[#D9D9D9] transition-colors"
          title="Share"
          aria-label="Share article"
        >
          <Share2 size={16} className="text-[#121212]" />
        </button>
        <button
          onClick={() => toggleBookmark.mutate()}
          className="w-10 h-10 flex items-center justify-center border border-[#D9D9D9] bg-[#FFFFFF] hover:bg-[#D9D9D9] transition-colors"
          title="Save"
          aria-label={isBookmarked ? "Remove from saved articles" : "Save article"}
          aria-pressed={isBookmarked}
        >
          <Bookmark size={16} className="text-[#121212]" fill={isBookmarked ? "#121212" : "none"} />
        </button>
      </div>

      <main className="max-w-[680px] mx-auto px-4 py-6 lg:py-10">
        {/* Breadcrumb */}
        <Breadcrumb className="mb-6">
          <BreadcrumbList className="font-ui text-xs">
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/" className="text-[#5B5B5B] hover:text-[#E3120B]">Home</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to={`/${article.category_slug}`} className="text-[#5B5B5B] hover:text-[#E3120B] capitalize">
                  {sectionLabel}
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-[#121212] line-clamp-1 max-w-[200px]">{article.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <article itemScope itemType="https://schema.org/NewsArticle">
          {/* Section label */}
          <Link to={`/${article.category_slug}`} className="section-label hover:underline mb-3 inline-block">
            {sectionLabel}
          </Link>
          {Array.isArray(article.tags) && article.tags.includes("Ghana Research Watch") && (
            <span className="section-label mb-3 inline-block"> · Ghana Research Watch</span>
          )}


          {/* Headline */}
          <h1 className="font-headline text-[32px] md:text-[38px] font-bold leading-[1.15] text-[#121212] mb-4" itemProp="headline">
            {article.title}
          </h1>

          {/* Subtitle */}
          {article.subtitle && (
            <p className="font-serif text-xl text-[#5B5B5B] leading-relaxed mb-5" itemProp="description">
              {article.subtitle}
            </p>
          )}

          {/* Hero image: Economist-style placement and caption (Zeb, 14 Dec 2026).
              Order on economist.com: headline, standfirst, then a 16:9 image the width of the text column,
              a small sans credit line ("Photograph: ..." / "Illustration: ...", ~15px, grey, small caps),
              then the date/byline and body. Stories with the auto /og chart card keep the old layout below,
              so only articles carrying a real image or illustration get this treatment. */}
          {hasEditorialImage && (
            <figure className="mt-1 mb-6">
              <div className="w-full aspect-[16/9]"><TreatedImg article={article as any} src={article.hero_image_url} alt={article.hero_image_caption || article.title} itemProp="image" eager /></div>
              {(article.hero_image_caption || article.hero_image_credit) && (
                <figcaption className="mt-1 font-ui text-[13px] leading-5 text-[#595959]">
                  {article.hero_image_caption && <span className="block">{article.hero_image_caption}</span>}
                  {article.hero_image_credit && (
                    <span className="block text-[15px] leading-5 text-[#595959] [font-variant-caps:small-caps] [font-variant-ligatures:none]">{heroCreditLabel(article.hero_image_credit)}</span>
                  )}
                </figcaption>
              )}
            </figure>
          )}

          {/* Byline */}
          <div className="border-t border-b border-[#D9D9D9] py-3 mb-8">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-ui text-[13px] text-[#5B5B5B]" itemProp="author">
                  By <a href={`/authors/${byline.slug}`} rel="author" className="underline hover:text-[#E3120B]">{byline.name}</a>
                  {byline.slug !== RESEARCH_BYLINE.slug && (article.category_slug === "data-and-research" || ["research", "data"].includes(article.section) || ["research", "data"].includes(article.category_slug)) && <> · Edited by <a href="/authors/zebrilla-najib" className="underline hover:text-[#E3120B]">Zebrilla Najib</a></>}
                  {" "}|{" "}StatsGH
                </span>
                <div className="mt-1"><PublishedUpdatedLine publishedAt={article.published_at} contentUpdatedAt={article.content_updated_at} /></div>
                <div className="font-ui text-xs text-[#5B5B5B] mt-1">
                  <ReadingTime content={article.body} />
                </div>
              </div>
              {/* Mobile share buttons */}
              <div className="flex items-center gap-1 lg:hidden">
                <button onClick={handleShare} className="p-2 hover:opacity-70" aria-label="Share article">
                  <Share2 size={16} className="text-[#5B5B5B]" />
                </button>
                <button
                  onClick={() => toggleBookmark.mutate()}
                  className="p-2 hover:opacity-70"
                  aria-label={isBookmarked ? "Remove from saved articles" : "Save article"}
                  aria-pressed={isBookmarked}
                >
                  <Bookmark size={16} className="text-[#5B5B5B]" fill={isBookmarked ? "#121212" : "none"} />
                </button>
              </div>
            </div>
          </div>
          <ArticleShareButtons position="top" title={article.title} url={`https://www.statsgh.com/${article.category_slug}/${article.slug}`} />

          {/* Developing-story updates (newest first) + corrections */}
          <StoryUpdates updates={updates} />

          {/* Correction note — shown when this article has a published correction */}
          <ArticleCorrectionNote articleId={article.id} />

          {/* Key numbers — only when real statistics were extracted */}
          <KeyNumbers articleId={article.id} keyData={article.key_data} whyItMatters={(article as any).why_it_matters} />

          {/* Hero Image */}
          {article.hero_image_url && !hasEditorialImage && (
            <figure className="mb-10">
              {isOgCardUrl(article.hero_image_url) ? <div className="w-full aspect-[16/9]"><KeyFigureTile article={article as any} size="lg" plain /></div> : <div className="w-full aspect-[16/9]"><TreatedImg article={article as any} src={article.hero_image_url} alt={article.title} itemProp="image" eager /></div>}
              {(article.hero_image_caption || article.hero_image_credit) && (
                <figcaption className="mt-2 font-ui text-[13px] text-[#5B5B5B]">
                  {article.hero_image_caption && <span className="block">{article.hero_image_caption}</span>}
                  {article.hero_image_credit && <span className="block text-xs text-[#767676]">{heroCreditLabel(article.hero_image_credit)}</span>}
                </figcaption>
              )}
            </figure>
          )}

          {/* Article Body */}
          {(() => {
            const bodyHtml = bodyWithHighlightedNumbers;
            const showAd = CALABASHE_ADS.enabled && !articleExcluded([article.category_slug, (article as any).section]);
            const [adHead, adTail] = showAd ? splitAfterParagraph(bodyHtml, 3) : [bodyHtml, ""];
            const healthy = isHealthPage([article.category_slug, (article as any).section, article.title, (article as any).tags]);
            return (
              <>
                <section
                  data-article-body="true"
                  className={showAd ? "prose prose-lg max-w-none mb-0" : "prose prose-lg max-w-none mb-8"}
                  itemProp="articleBody"
                  dangerouslySetInnerHTML={{ __html: adHead }}
                />
                {showAd && (
                  <>
                    <CalabasheBanner placement="articleInline" mobile="300x250" desktop="300x250" className="my-8" />
                    {adTail && (
                      <section
                        data-article-body-continued="true"
                        className="prose prose-lg max-w-none mb-8"
                        dangerouslySetInnerHTML={{ __html: adTail }}
                      />
                    )}
                    {healthy && <CalabasheContextualCard pageSlug={article.slug} />}
                  </>
                )}
              </>
            );
          })()}
          <HowThisWasMade authorName={article.author_name} isResearch={article.category_slug === "data-and-research" || ["research", "data"].includes(article.section) || ["research", "data"].includes(article.category_slug)} />
          <ArticleShareRow title={article.title} url={`https://www.statsgh.com/${article.category_slug}/${article.slug}`} />
          <ArticleShareButtons position="bottom" title={article.title} url={`https://www.statsgh.com/${article.category_slug}/${article.slug}`} />
          <ArticleNewsletterSignup />
          {article.research_scope?.trim() && !(article.body || "").includes("Research Scope") && (
            <aside className="mb-8 border border-[#D9D9D9] p-4">
              <h3 className="font-ui text-xs font-bold uppercase tracking-[0.12em] text-[#5B5B5B] mb-2">Research Scope</h3>
              <TextBlocks text={article.research_scope} className="font-serif text-[15px] text-[#121212]" gap="mt-2" />
            </aside>
          )}

          {/* Predictive scenarios */}
          {Array.isArray((article as any).article_scenarios) && (article as any).article_scenarios.length > 0 && (
            <aside className="my-10 border border-[#D9D9D9] p-6 bg-white">
              <h2 className="font-ui text-xs font-bold uppercase tracking-[0.14em] text-[#5B5B5B] mb-4">
                What happens next
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                {(article as any).article_scenarios.map((s: any, i: number) => (
                  <div key={i} className="border-l-2 border-[#E3120B] pl-4">
                    <p className="font-ui text-[10px] uppercase tracking-[0.12em] text-[#5B5B5B]">
                      {s.probability || "—"} probability
                    </p>
                    <h3 className="font-headline text-lg font-bold text-[#121212] mt-1">{s.label}</h3>
                    {s.mechanism && <p className="font-ui text-sm text-[#5B5B5B] mt-2">{s.mechanism}</p>}
                    {s.impact && <p className="font-ui text-sm text-[#121212] mt-2 italic">{s.impact}</p>}
                  </div>
                ))}
              </div>
            </aside>
          )}

          {/* Comments */}
          <div className="mb-12">
            <CommentSection articleId={article.id} />
          </div>

          {/* Video */}
          {article.video_url && (
            <div className="mb-10">
              <h2 className="font-headline text-xl font-bold mb-4 text-[#121212] border-b border-[#D9D9D9] pb-2">Video</h2>
              <div className="aspect-video"><iframe src={article.video_url} className="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div>
            </div>
          )}

          {/* Audio */}
          {article.audio_url && (
            <div className="mb-10">
              <h2 className="font-headline text-xl font-bold mb-4 text-[#121212] border-b border-[#D9D9D9] pb-2">Listen</h2>
              <audio controls className="w-full"><source src={article.audio_url} type="audio/mpeg" /></audio>
            </div>
          )}
        </article>

        {/* Data Citations */}
        {linkedIndicators && linkedIndicators.length > 0 && (
          <aside className="my-12 border-t border-b border-[#D9D9D9] py-8">
            <h2 className="font-headline text-xl font-bold mb-6 flex items-center gap-2 text-[#121212]">
              <Database className="h-5 w-5 text-[#5B5B5B]" />
              Data used
            </h2>
            {linkedIndicators && linkedIndicators.length > 0 && (
              <div className="mb-8">
                <h3 className="font-ui text-xs font-bold uppercase tracking-[0.12em] text-[#5B5B5B] mb-4 flex items-center gap-2">
                  <TrendingUp className="h-3.5 w-3.5" /> Indicators cited
                </h3>
                <div className="space-y-3">
                  {linkedIndicators.map((item: any) => (
                    <div key={item.id} className="flex items-start justify-between p-4 bg-[#FFFFFF] border border-[#D9D9D9]">
                      <div className="flex-1">
                        <Link to={`/data/${item.indicator?.slug}`} className="font-medium text-[#121212] hover:text-[#E3120B] hover:underline">
                          {item.indicator?.name}
                        </Link>
                        <div className="font-ui text-sm text-[#5B5B5B] mt-1 flex flex-wrap gap-x-2">
                          {item.cited_value !== null && <span className="font-mono font-bold text-[#121212]">{item.cited_value.toLocaleString()} {item.indicator?.unit}</span>}
                          {item.cited_date && <span>{new Date(item.cited_date).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</span>}
                          {item.geography && <span>{item.geography.name}</span>}
                        </div>
                        {item.context_note && <p className="font-ui text-xs text-[#5B5B5B] mt-1 italic">{item.context_note}</p>}
                      </div>
                      <Link to={`/data/${item.indicator?.slug}`}><Button size="sm" variant="ghost" className="text-[#5B5B5B] hover:text-[#E3120B]"><ExternalLink className="h-3.5 w-3.5" /></Button></Link>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {/* Source credits are never rendered publicly (Zeb, 3 Nov 2026); internal records are kept. */}
          </aside>
        )}

        {/* Related Articles */}
        <NumbersBehindStory articleId={article.id} keyData={article.key_data} publishedAt={(article as any).published_at} />
        <RelatedTracker title={article.title} tags={article.tags} category_slug={article.category_slug} section={(article as any).section} />
        <RelatedArticles articleId={article.id} tags={article.tags} categorySlug={article.category_slug} maxItems={3} />
      </main>

      <Footer />
    </div>
  );
};

export default ArticleContent;
