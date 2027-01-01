"use client";
import { useEffect, useState } from "react";

/**
 * Article share buttons (Zeb, 1 Jan 2027): WhatsApp, X and Copy link, plus the native
 * share sheet on mobile where the browser offers it. Plain links, inline SVG icons,
 * no third-party scripts. Shared links carry utm_source / utm_medium=social.
 */
const withUtm = (url: string, source: "whatsapp" | "x") =>
  `${url}${url.includes("?") ? "&" : "?"}utm_source=${source}&utm_medium=social`;

const btn =
  "inline-flex items-center gap-1.5 h-9 px-3 border border-[#D9D9D9] bg-[#FFFFFF] font-ui text-[13px] text-[#121212] hover:bg-[#F2F2F2] transition-colors";

const WhatsAppIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.23 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z" />
  </svg>
);

const XIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const LinkIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
  </svg>
);

export function ArticleShareButtons({ title, url, position }: { title: string; url: string; position: "top" | "bottom" }) {
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    // Native share sheet: offer it on phones and tablets only, where the browser supports it.
    const mobile = typeof window.matchMedia === "function" && window.matchMedia("(max-width: 1023px)").matches;
    setCanNativeShare(mobile && typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const waUrl = withUtm(url, "whatsapp");
  const xUrl = withUtm(url, "x");
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${title} ${waUrl}`)}`;
  const x = `https://x.com/intent/post?text=${encodeURIComponent(title)}&url=${encodeURIComponent(xUrl)}`;

  const copy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title, url });
    } catch {
      /* dismissed */
    }
  };

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${position === "top" ? "-mt-4 mb-8" : "mt-2 mb-8"}`}
      role="group"
      aria-label="Share this article"
      data-share-buttons={position}
    >
      <span className="font-ui text-[13px] text-[#5B5B5B] mr-1">Share</span>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={btn} aria-label="Share on WhatsApp" data-share-button="whatsapp">
        <WhatsAppIcon />
        <span>WhatsApp</span>
      </a>
      <a href={x} target="_blank" rel="noopener noreferrer" className={btn} aria-label="Share on X" data-share-button="x">
        <XIcon />
        <span>X</span>
      </a>
      <button type="button" onClick={copy} className={btn} aria-label="Copy link to this article" data-share-button="copy">
        <LinkIcon />
        <span>{copied ? "Link copied" : "Copy link"}</span>
      </button>
      {canNativeShare && (
        <button type="button" onClick={nativeShare} className={`${btn} lg:hidden`} aria-label="Share using your device" data-share-button="native">
          <ShareIcon />
          <span>Share</span>
        </button>
      )}
      <span role="status" aria-live="polite" className="sr-only">{copied ? "Link copied" : ""}</span>
    </div>
  );
}
