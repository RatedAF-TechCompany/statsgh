// Edge wrapper around the OpenNext worker: canonical host + HTTPS before Next runs.
// @ts-ignore generated at build time by opennextjs-cloudflare
import handler from "./.open-next/worker.js";

import { DEFAULT_AUTHOR_SLUG, PUBLIC_AUTHOR_SLUGS } from "./src/lib/authorSlugs";


// @ts-ignore
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const CANONICAL_HOST = "www.statsgh.com";
const REDIRECT_HOSTS = new Set(["statsgh.com", "www.statsgh.com"]);

const permanent = (loc: string) =>
  new Response(null, { status: 301, headers: { Location: loc, "Cache-Control": "public, max-age=3600" } });

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    try {
      let res = await handleFetch(request, env, ctx);
      // Social-card images must stay crawlable (no robots.txt block) but should not be indexed as pages.
      if (new URL(request.url).pathname.startsWith("/og/")) {
        res = new Response(res.body, res);
        res.headers.set("X-Robots-Tag", "noindex");
      }
      if (res.status >= 500 && res.status !== 503) {
        const u = new URL(request.url);
        // Keep a short body excerpt (Next's error digest / message) so the alert and Workers
        // Observability show WHY it failed, not just that it did (22 Nov 2026 RSC 500s had no detail).
        const excerpt = await res.clone().text().then((t) => t.slice(0, 600)).catch(() => "");
        console.error("http5xx", res.status, request.method, u.pathname + u.search, isRsc(request, u) ? "rsc" : "html", excerpt);
        ctx.waitUntil(reportError(env, `HTTP ${res.status} ${u.pathname.split("/").slice(0, 2).join("/") || "/"}`,
          `${request.method} ${u.pathname}${u.search}\nStatus: ${res.status}\nVersion: ${env.CF_VERSION_METADATA?.id || "?"}` +
          `\nKind: ${isRsc(request, u) ? "RSC (client navigation/prefetch)" : "HTML"}\nUA: ${(request.headers.get("user-agent") || "").slice(0, 160)}` +
          (excerpt ? `\n\nResponse excerpt:\n${excerpt}` : "")));
      }
      // Never show visitors or crawlers a raw 5xx for a normal page request (the alert above still fires):
      // answer with a small branded 503 + Retry-After, which crawlers treat as "come back later", not "broken".
      if (res.status >= 500 && isHtmlPageRequest(request, new URL(request.url))) return friendlyErrorPage(request);
      return res;
    } catch (e: any) {
      const u = new URL(request.url);
      ctx.waitUntil(reportError(env, `Exception ${String(e?.name || "Error")}: ${String(e?.message || e).slice(0, 80)}`,
        `${request.method} ${u.pathname}${u.search}\nVersion: ${env.CF_VERSION_METADATA?.id || "?"}\n\n${String(e?.stack || e).slice(0, 4000)}`));
      if (isHtmlPageRequest(request, u)) return friendlyErrorPage(request);
      throw e;
    }
  },
};

// ---- Graceful failure (28 Nov 2026): the shared database was starved of disk IO and Next answered raw 500s.
function isHtmlPageRequest(request: Request, url: URL): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (isRsc(request, url)) return false; // client navigations fall back to a full page load on their own
  if (/^\/(api|__|_next|og|admin|auth)(\/|$)/.test(url.pathname)) return false;
  return (request.headers.get("accept") || "").includes("text/html");
}
function friendlyErrorPage(request: Request): Response {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="robots" content="noindex"><title>StatsGH is catching its breath</title>` +
    `<style>body{font-family:Georgia,serif;max-width:34rem;margin:15vh auto;padding:0 1rem;color:#121212}a{color:#E3120B}</style></head><body>` +
    `<h1>StatsGH is catching its breath</h1><p>This page could not load just now. It is a temporary problem on our side, not something you did.</p>` +
    `<p>Please try again in a minute, or go to the <a href="https://www.statsgh.com/">homepage</a>.</p></body></html>`;
  return new Response(request.method === "HEAD" ? null : body, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "30", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
// Links built from a missing slug ("/trade-and-industry/null", "/null") can never exist: answer 404 at the edge
// instead of letting Next hit the database for them (those lookups surfaced as 500s while the database was slow).
function isJunkSlugPath(url: URL): boolean {
  const segs = url.pathname.split("/").filter(Boolean);
  const last = segs[segs.length - 1];
  return last === "null" || last === "undefined" || last === "NaN";
}

// ---- Error alerts: email officeofnajib@gmail.com via public.sg_notifications (max 1 per error type per hour) ----
const errorSeen = new Map<string, number>(); // per-isolate pre-filter; the database enforces the hourly limit globally
async function reportError(env: any, type: string, detail: string): Promise<void> {
  try {
    if (!env.SG_ALERT_SECRET) return;
    const t = Date.now();
    if ((errorSeen.get(type) ?? 0) > t - 3600_000) return;
    if (errorSeen.size > 500) errorSeen.clear();
    console.error("reportError", type);
    const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/sg_report_worker_error`, {
      method: "POST",
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_secret: env.SG_ALERT_SECRET, p_type: type, p_detail: detail }),
      signal: AbortSignal.timeout(5000),
    });
    // Only suppress repeats once the alert was actually recorded: while the database is down the
    // insert fails, and the old pre-filter then silenced that error type in this isolate for an hour.
    if (r.ok) errorSeen.set(type, t);
  } catch { /* alerting must never break a request */ }
}

// ---- Outbound editor email via the Cloudflare send_email binding (free; delivers only to verified addresses).
// statsgh.com mail is on Zoho, so Cloudflare Email Routing is NOT enabled there; the sender uses the account's
// routing-enabled domain. Called by public.sg_send_pending_notifications() with a shared secret (Vault + Worker secret).
const MAIL_FROM = { name: "StatsGH Alerts", email: "statsgh-alerts@ghanacrimes.com" };
const _enc = new TextEncoder();
async function safeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", _enc.encode(a)),
    crypto.subtle.digest("SHA-256", _enc.encode(b)),
  ]);
  const x = new Uint8Array(da), y = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function normalizeForwardedHost(request: Request, url: URL): Request {
  const h = request.headers;
  if (!h.has("x-forwarded-host") && !h.has("x-host") && !h.has("x-forwarded-server") && !h.has("forwarded")) {
    return request;
  }
  const clean = new Headers(h);
  clean.set("x-forwarded-host", url.hostname);
  clean.set("x-forwarded-proto", url.protocol.replace(/:$/, ""));
  clean.delete("x-host");
  clean.delete("x-forwarded-server");
  clean.delete("forwarded");
  return new Request(request, { headers: clean });
}

async function internalMail(request: Request, env: any): Promise<Response> {
  if (!env.SG_MAIL_SECRET || !(await safeEqual(request.headers.get("x-sg-mail") || "", env.SG_MAIL_SECRET))) return new Response("forbidden", { status: 403 });
  if (!env.EMAIL) return new Response("no email binding", { status: 500 });
  try {
    const m: any = await request.json();
    const r = await env.EMAIL.send({ to: String(m.to || "officeofnajib@gmail.com"), from: MAIL_FROM,
      subject: String(m.subject || "").slice(0, 180), text: String(m.text || ""), replyTo: "officeofnajib@gmail.com" });
    return Response.json({ id: r?.messageId || null });
  } catch (e: any) {
    return Response.json({ error: String(e?.code || ""), message: String(e?.message || e) }, { status: 502 });
  }
}

// ---- Site forms (contact, advertise, sponsored reports, fellowship, API, WhatsApp, fact-check claims).
// Cloudflare Turnstile (free) is verified here with the Worker secret TURNSTILE_SECRET; the row is written by
// public.sg_submit_form, which checks the Worker secret and applies per-email and site-wide rate limits.
const FORM_KINDS = new Set(["contact", "advertise", "sponsored", "fellowship", "api", "whatsapp", "factcheck"]);
const FORM_MSG: Record<string, string> = {
  bad_email: "Please enter a valid email address.", bad_input: "Please fill in your name and message.",
  rate_limited: "Too many messages just now. Please try again in a few minutes.", bad_kind: "Unknown form.",
};
async function submitForm(request: Request, env: any): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (origin && origin !== "https://www.statsgh.com") return Response.json({ error: "Forbidden" }, { status: 403 });
  let b: any;
  try { b = await request.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  if (b?.website) return Response.json({ ok: true }); // honeypot
  const kind = String(b?.kind || "");
  if (!FORM_KINDS.has(kind)) return Response.json({ error: FORM_MSG.bad_kind }, { status: 400 });
  if (!env.TURNSTILE_SECRET || !env.SG_ALERT_SECRET) return Response.json({ error: "Form temporarily unavailable." }, { status: 503 });
  const fd = new FormData();
  fd.append("secret", env.TURNSTILE_SECRET);
  fd.append("response", String(b?.token || ""));
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) fd.append("remoteip", ip);
  const ts: any = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: fd })
    .then((r) => r.json()).catch(() => ({ success: false }));
  if (!ts?.success) return Response.json({ error: "Please complete the security check and try again." }, { status: 400 });
  const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/sg_submit_form`, {
    method: "POST",
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_secret: env.SG_ALERT_SECRET, p_kind: kind, p_name: s(b.name, 100), p_email: s(b.email, 254),
      p_organisation: s(b.organisation, 150), p_subject: s(b.subject, 150), p_message: s(b.message, 3000) }),
  });
  const out = r.ok ? await r.json().catch(() => "error") : "error";
  if (out === "ok") return Response.json({ ok: true });
  return Response.json({ error: FORM_MSG[out] || "Could not send your message. Please email Officeofnajib@gmail.com instead." }, { status: out === "rate_limited" ? 429 : 400 });
}

const EDGE_REDIRECTS: Record<string, string> = {
  "/latest": "/news",
  // Research plan (15 Nov 2026): one indicator hub. /data listed "0 indicators" and /trackers had no
  // page of its own. /markets stays: it is the Markets news section. Hub-to-hub only; no article redirects.
  "/data": "/indicators",
  "/trackers": "/indicators",
  "/apple-touch-icon.png": "/favicon.png",
  "/apple-touch-icon-precomposed.png": "/favicon.png",
  "/markets-data/ghana-fixed-income-trading-hits-gh¢1-28-billion": "/markets/ghana-fixed-income-trading-mxweqj6f",
};

// WordPress/PHP/secret-file probes and empty user agents get a cheap 403 before any SSR.
// (Cloudflare zone WAF rules would be better, but the deploy credential has zone read only.)
const PROBE = /^\/(wp-admin|wp-login|wp-content|wp-includes|wp-json|wordpress|xmlrpc|phpmyadmin|cgi-bin|vendor\/phpunit)(\/|\.|$)|\.(php\d?|asp|aspx|jsp|cgi|env|ini|sql|bak|git)(\/|$)|^\/\.(env|git|aws|ssh|htaccess|htpasswd|DS_Store)/i;
function isVerifiedBot(request: Request): boolean {
  const cf: any = (request as any).cf || {};
  return Boolean(cf.verifiedBotCategory || cf.botManagement?.verifiedBot);
}
const INDEXNOW_KEY = "f70a60bf3e4b687b44870e6ce7d2b987";

// Junk Next.js requests (scanner POSTs with a Next-Action header; RSC requests with a malformed
// Next-Router-State-Tree header) made Next throw and return 500, which fired the Site-error alert emails.
// The site has no Server Actions, so answer these at the edge with 404 / 400 before Next runs.
function nextJunkResponse(request: Request): Response | null {
  const h = { "Content-Type": "text/plain", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (request.headers.has("next-action")) return new Response("Not Found", { status: 404, headers: h });
  const t = request.headers.get("next-router-state-tree");
  if (t !== null) {
    let ok = false;
    try {
      const v = JSON.parse(decodeURIComponent(t));
      ok = t.length <= 40000 && Array.isArray(v) && v.length >= 2 && (typeof v[0] === "string" || Array.isArray(v[0])) &&
        v[1] !== null && typeof v[1] === "object" && !Array.isArray(v[1]);
    } catch {}
    if (!ok) return new Response("Bad Request", { status: 400, headers: h });
  }
  return null;
}

async function handleFetch(request: Request, env: any, ctx: any): Promise<Response> {
  {
    const url = new URL(request.url);
    const junk = nextJunkResponse(request);
    if (junk) return junk;
    if (!isVerifiedBot(request) && (PROBE.test(url.pathname) || !(request.headers.get("user-agent") || "").trim())) {
      return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "public, max-age=3600", "Content-Type": "text/plain" } });
    }
    if (url.pathname.replace(/\/+$/, "") === "/indexnow" && (request.method === "GET" || request.method === "HEAD")) {
      return new Response(INDEXNOW_KEY, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
    }
    if (REDIRECT_HOSTS.has(url.hostname) && (url.protocol === "http:" || url.hostname !== CANONICAL_HOST)) {
      url.protocol = "https:";
      url.hostname = CANONICAL_HOST;
      url.port = "";
      // Strip the trailing slash in the same hop so apex + slash is one 301, not two.
      if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.replace(/\/+$/, "");
      return new Response(null, { status: 301, headers: { Location: url.toString(), "Cache-Control": "public, max-age=3600" } });
    }
    // Public author profiles are listed in PUBLIC_AUTHOR_SLUGS; every other /authors/<slug> 301s to the in-house byline.
    const m = url.pathname.match(/^\/authors\/([^/]+)\/?$/);
    if (m && !(PUBLIC_AUTHOR_SLUGS as readonly string[]).includes(m[1])) {
      return new Response(null, { status: 301, headers: { Location: `https://www.statsgh.com/authors/${DEFAULT_AUTHOR_SLUG}`, "Cache-Control": "public, max-age=3600" } });
    }
    if ((request.method === "GET" || request.method === "HEAD") && isJunkSlugPath(url)) {
      return new Response(request.method === "HEAD" ? null : "Page not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600", "X-Robots-Tag": "noindex" } });
    }
    if (url.pathname === "/__forms/submit") return request.method === "POST" ? submitForm(request, env) : new Response("not found", { status: 404 });
    if (url.pathname === "/__internal/mail") return request.method === "POST" ? internalMail(request, env) : new Response("not found", { status: 404 });
    let pathKey = url.pathname.replace(/\/+$/, "") || "/";
    try { pathKey = decodeURIComponent(pathKey); } catch {}
    const alias = EDGE_REDIRECTS[pathKey];
    if (alias && (request.method === "GET" || request.method === "HEAD")) return permanent(`https://${CANONICAL_HOST}${alias}`);

    // A citation glued onto a live story URL. next.config cannot express the spaces.
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/world/zimbabwe-keeps-1-january-lithium-concentrate-export-ban-and-forms-a-committee-on-delays-2026-12") && url.pathname !== "/world/zimbabwe-keeps-1-january-lithium-concentrate-export-ban-and-forms-a-committee-on-delays-2026-12") {
      return permanent("https://www.statsgh.com/world/zimbabwe-keeps-1-january-lithium-concentrate-export-ban-and-forms-a-committee-on-delays-2026-12");
    }
    if (url.pathname === "/api/revalidate" || url.pathname === "/api/revalidate-live") return revalidateAndPurge(request, url, env, ctx as any);
    if (url.pathname === "/api/gse-heatmap" && (request.method === "GET" || request.method === "HEAD")) return gseHeatmapCached(request, url, env, ctx as any);
    if (!isCacheable(request, url)) return origin(request, url, env, ctx);
    return edgeCached(request, url, env, ctx as any);
  }
}

function isRsc(request: Request, url: URL): boolean {
  return url.searchParams.has("_rsc") || request.headers.has("rsc") || request.headers.has("next-router-state-tree");
}

// Root cause of the 22 Nov 2026 RSC 500s (wrangler tail): "This promise was created by a request that
// has since ended, so it can never settle" (handle_cross_request_promise_resolution). A crawler fired
// parallel prefetches and dropped one mid-render; a lazily-initialised promise that request had started
// inside Next/OpenNext was shared with the others and could never settle, so every request awaiting it in
// that isolate answered 500 until the isolate recycled. Registering each render with ctx.waitUntil keeps
// the creating request alive until Next has produced its response, even if the client disconnects.
function runNext(request: Request, env: unknown, ctx: any): Promise<Response> {
  const normalized = normalizeForwardedHost(request, new URL(request.url));
  const p: Promise<Response> = (handler as any).fetch(normalized, env, ctx);
  try { ctx?.waitUntil?.(p.then(() => undefined, () => undefined)); } catch {}
  return p;
}

async function origin(request: Request, url: URL, env: unknown, ctx: unknown): Promise<Response> {
    let res: Response = await runNext(isRsc(request, url) && request.method === "GET" ? request.clone() : request, env, ctx);
    // RSC (client navigation/prefetch) GETs are never edge-cached, so a transient render failure
    // surfaces directly as a 500. Retry once before giving up; GET renders are side-effect free.
    if (res.status >= 500 && res.status !== 503 && request.method === "GET" && isRsc(request, url)) {
      console.error("rsc5xx-retry", res.status, url.pathname + url.search);
      res = await runNext(request, env, ctx);
    }
    if (request.method !== "GET" && request.method !== "HEAD") return res;
    // Next emits 308 for permanent redirects; serve the conventional 301.
    if (res.status === 308) {
      const loc = res.headers.get("Location");
      if (loc) return permanent(loc);
    }
    // Missing or mistyped addresses (articles, indicators, anything else) stay a real 404 with
    // noindex: no redirect to a section, a listing, /news or the homepage (Zeb, 15 Nov 2026).
    // Exact same-story variants (case, hyphens, missing ID suffix) are still 301'd to that story by
    // the article route itself; nothing is ever sent to a different story.
    return res;
}

// Edge HTML cache (free Cache API), same pattern as GhanaCrimes fd55e6e: SSR CPU trips the
// Workers free-plan limit (1102/503) under crawler load, so anonymous GETs are served from
// the colo cache and refreshed in the background once older than 5 minutes.
const FRESH_SECONDS = 300;
// Keep stale copies for a week (was 1 day) so a slow or failing origin can still be covered by the last good page.
const MAX_STALE_SECONDS = 7 * 86400;
// 28 Nov 2026 (database overload): published stories rarely change, and publishing purges the home, section and
// story copies, so articles stay fresh for an hour and data pages for 15 minutes. Home/sections stay at 5 minutes.
const ARTICLE_FRESH_SECONDS = 3600;
const DATA_FRESH_SECONDS = 900;
const DATA_PREFIXES = ["/markets/", "/indicators", "/data/", "/data-vault", "/dashboards", "/trackers", "/reports", "/companies",
  "/calendar", "/explorer", "/rankings", "/regions", "/budget", "/elections", "/week-in-numbers", "/tools", "/glossary", "/sources"];
const HUB_PATHS = new Set(["/", "/news", "/top-stories", "/live", "/search"]);
// Generated OG/social images (satori + resvg, the most CPU-hungry route) never change for a
// given slug once published, so keep them fresh for a week instead of re-rendering every 5 min.
const OG_FRESH_SECONDS = 7 * 86400;
const OG_MAX_STALE_SECONDS = 30 * 86400;
// Cache 404s briefly so crawler storms on dead/legacy URLs (wp-*, *.php) don't SSR every hit.
const NOT_FOUND_FRESH_SECONDS = 600;

function freshSeconds(url: URL, status: number): number {
  if (status === 404) return NOT_FOUND_FRESH_SECONDS;
  if (url.pathname.startsWith("/og/")) return OG_FRESH_SECONDS;
  if (url.pathname === "/live" || url.pathname.startsWith("/live/")) return 60;
  if (url.pathname === "/markets/gse-heatmap") return 60; // live market map: the page also polls /api/gse-heatmap
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (HUB_PATHS.has(path)) return FRESH_SECONDS;
  if (DATA_PREFIXES.some((p) => path === p.replace(/\/$/, "") || path.startsWith(p.endsWith("/") ? p : p + "/"))) return DATA_FRESH_SECONDS;
  if (path.split("/").filter(Boolean).length >= 2 && !path.startsWith("/authors/")) return ARTICLE_FRESH_SECONDS;
  return FRESH_SECONDS;
}
// Sitemaps and feeds are now edge-cached for 5 minutes too (they were rebuilt from the database on every crawl);
// anything Next marks no-store/private is still never cached.
const NO_CACHE_PREFIXES = ["/admin", "/api", "/auth", "/_next/data", "/reader", "/search", "/verify-comment", "/newsletter/preferences"];
const TRACKING = /^(utm_|fbclid$|gclid$|ref$|s$|t$)/;

function isCacheable(request: Request, url: URL): boolean {
  if (request.method !== "GET") return false;
  if (NO_CACHE_PREFIXES.some((p) => url.pathname.startsWith(p))) return false;
  if (isRsc(request, url)) return false;
  if (/sb-|auth/i.test(request.headers.get("cookie") || "")) return false;
  return true;
}

// Bump CACHE_GEN to drop every edge HTML copy at once (zone purge isn't available to the deploy token).
const CACHE_GEN = "19"; // 1 Jan 2027: article share buttons and newsletter sign-up box
function cacheKey(url: URL): Request {
  const k = new URL(url.toString());
  k.searchParams.set("__gen", CACHE_GEN);
  for (const name of [...k.searchParams.keys()]) if (TRACKING.test(name)) k.searchParams.delete(name);
  return new Request(k.toString(), { method: "GET" });
}

async function fetchAndStore(request: Request, url: URL, key: Request, env: unknown, ctx: any): Promise<Response> {
  const res = await origin(request, url, env, ctx);
  const noStore = /no-store|private/i.test(res.headers.get("cache-control") || "");
  if ((res.status === 200 || res.status === 301 || res.status === 404) && !res.headers.has("set-cookie") && !noStore) {
    const copy = new Response(res.clone().body, res);
    const og = url.pathname.startsWith("/og/");
    copy.headers.set("x-edge-cached-at", String(Date.now()));
    copy.headers.set("x-edge-fresh", String(freshSeconds(url, res.status)));
    copy.headers.set("Cache-Control", `public, max-age=${res.status === 404 ? NOT_FOUND_FRESH_SECONDS : og ? OG_MAX_STALE_SECONDS : MAX_STALE_SECONDS}`);
    ctx.waitUntil((caches as any).default.put(key, copy));
  }
  return res;
}

async function edgeCached(request: Request, url: URL, env: unknown, ctx: any): Promise<Response> {
  const key = cacheKey(url);
  const cache = (caches as any).default as Cache;
  const hit = await cache.match(key);
  if (hit) {
    const age = (Date.now() - Number(hit.headers.get("x-edge-cached-at") || 0)) / 1000;
    const fresh = Number(hit.headers.get("x-edge-fresh") || FRESH_SECONDS);
    const out = new Response(hit.body, hit);
    out.headers.delete("x-edge-fresh");
    out.headers.set("Cache-Control", url.pathname.startsWith("/og/") ? "public, max-age=86400" : "public, max-age=0, must-revalidate");
    out.headers.set("x-edge-cache", age > fresh ? "STALE" : "HIT");
    if (age > fresh) ctx.waitUntil(fetchAndStore(request.clone(), url, key, env, ctx).catch(() => {}));
    return out;
  }
  return fetchAndStore(request, url, key, env, ctx);
}

// Publishing: let Next revalidate as before, then drop the edge copies of the home,
// section and article pages so the new story shows without waiting for the 5-min window.
async function revalidateAndPurge(request: Request, url: URL, env: unknown, ctx: any): Promise<Response> {
  const res: Response = await runNext(request, env, ctx);
  if (res.status !== 200) return res;
  try {
    const body = await res.clone().json();
    const paths = ["/", "/top-stories", "/news", "/feed.xml", "/live", "/news-sitemap.xml", "/sitemap.xml"];
    if (typeof body?.article === "string") paths.push(body.article, "/" + body.article.split("/")[1]);
    if (body?.path) {
      const live = String(body.path).replace(/^\/live\//, "").replace(/^\//, "");
      paths.push("/live", live ? `/live/${live}` : "/live");
    }
    const cache = (caches as any).default as Cache;
    await Promise.all(paths.map((p) => cache.delete(cacheKey(new URL(`https://${CANONICAL_HOST}${p}`)))));
  } catch {}
  return res;
}

// ---- GSE heat map JSON (30 Nov 2026). Edge copy fresh for 60s in GSE trading hours (Mon-Fri 10:00-15:00 GMT) and
// 5 min otherwise; a stale copy is served while one background rebuild runs, and kept if the rebuild fails.
function gseTrading(d = new Date()): boolean {
  const day = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return day >= 1 && day <= 5 && m >= 600 && m < 900;
}
async function gseHeatmapCached(request: Request, url: URL, env: unknown, ctx: any): Promise<Response> {
  const cache = (caches as any).default as Cache;
  const key = new Request(`https://${CANONICAL_HOST}/api/gse-heatmap?__gen=gse1`, { method: "GET" });
  const fresh = gseTrading() ? 60 : 300;
  let hitRef: Response | undefined;
  const build = async (): Promise<Response | null> => {
    const hit = hitRef;
    const res = await origin(new Request(`https://${CANONICAL_HOST}/api/gse-heatmap`, { headers: { accept: "application/json", "user-agent": "statsgh-edge" } }), url, env, ctx);
    if (res.status !== 200) return null;
    let body = await res.text();
    let liveAt = "";
    try {
      const j = JSON.parse(body);
      if (j?.market?.mode === "live") liveAt = String(Date.now());
      // If the live feed failed this time but we hold a live copy of the same session under 15 min old, keep it rather
      // than flipping the map back to the previous close mid-session.
      else if (hit && hit.headers.get("x-live-at") && Date.now() - Number(hit.headers.get("x-live-at")) < 15 * 60_000) {
        const prev = await hit.clone().json().catch(() => null);
        if (prev?.market?.mode === "live" && prev?.market?.sessionDate >= (j?.market?.sessionDate ?? "")) { body = JSON.stringify(prev); liveAt = String(hit.headers.get("x-live-at")); }
      }
    } catch {}
    const headers: Record<string, string> = { "Content-Type": "application/json; charset=utf-8", "x-edge-cached-at": String(Date.now()), "Cache-Control": "public, max-age=86400" };
    if (liveAt) headers["x-live-at"] = liveAt;
    const out = new Response(body, { status: 200, headers });
    ctx.waitUntil(cache.put(key, out.clone()));
    return out;
  };
  const send = (r: Response, state: string) => {
    const o = new Response(request.method === "HEAD" ? null : r.body, r);
    o.headers.set("Cache-Control", "public, max-age=15");
    o.headers.set("x-edge-cache", state);
    o.headers.delete("x-edge-cached-at");
    o.headers.delete("x-live-at");
    return o;
  };
  const hit = await cache.match(key);
  if (hit) {
    const age = (Date.now() - Number(hit.headers.get("x-edge-cached-at") || 0)) / 1000;
    hitRef = hit.clone();
    if (age <= fresh) return send(hit, "HIT");
    ctx.waitUntil(build().catch(() => null));
    return send(hit, "STALE");
  }
  const built = await build().catch(() => null);
  if (built) return send(built, "MISS");
  return new Response(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
