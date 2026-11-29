import { Fragment, type ReactNode } from "react";
import { splitSentences, groupSentences } from "@/lib/paragraphs";

/**
 * Renders editor-entered plain text (author bios, story update boxes, research scope notes) as
 * tidy paragraphs. Blank lines start a new paragraph, single line breaks stay as <br>, "- " / "1. "
 * lines become lists, "## " headings become a bold line, and the light Markdown editors type
 * (**bold**, [text](url)) plus bare URLs and email addresses become real formatting and links.
 * Text is never rewritten; React escapes everything, so no HTML is injected.
 */
const INLINE = /\[([^\]\n]{1,200})\]\(((?:https?:\/\/|\/|mailto:)[^)\s]+)\)|\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const SITE = /^https?:\/\/(www\.)?statsgh\.com/i;

function linkProps(href: string) {
  return /^https?:\/\//i.test(href) && !SITE.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

export function inlineText(text: string, linkClass = "underline text-[#E3120B]"): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    if (m[1] && m[2]) {
      const href = SITE.test(m[2]) ? m[2].replace(SITE, "") || "/" : m[2];
      out.push(<a key={k++} href={href} className={linkClass} {...linkProps(m[2])}>{m[1]}</a>);
    } else if (m[3]) {
      out.push(<strong key={k++}>{m[3]}</strong>);
    } else if (m[4]) {
      const href = SITE.test(m[4]) ? m[4].replace(SITE, "") || "/" : m[4];
      out.push(<a key={k++} href={href} className={linkClass} {...linkProps(m[4])}>{SITE.test(m[4]) ? `statsgh.com${href === "/" ? "" : href}` : m[4]}</a>);
    } else if (m[5]) {
      out.push(<a key={k++} href={`mailto:${m[5]}`} className={linkClass}>{m[5]}</a>);
    }
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const LONG = 600;
const BULLET = /^\s*[-*•]\s+/;
// Markdown table rows ("| a | b |") and the "|---|---|" separator under a header row.
const TABLE_ROW = /^\|.*\|$/;
const TABLE_SEP = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;
const cells = (l: string) => l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const NUMBERED = /^\s*\d+[.)]\s+/;

export function TextBlocks({ text, className = "", pClassName = "", gap = "mt-3" }: { text: string | null | undefined; className?: string; pClassName?: string; gap?: string }) {
  if (!text || !text.trim()) return null;
  const clean = text.replace(/\r\n?/g, "\n").replace(/\\n/g, "\n").trim();
  // Each blank-line block becomes one or more runs: plain lines (one paragraph, <br> between
  // lines) or consecutive "- " / "1. " lines (one list).
  type Run = { kind: "p" | "ul" | "ol" | "table"; lines: string[] };
  const runs: Run[] = [];
  for (const block of clean.split(/\n\s*\n+/)) {
    let cur: Run | null = null;
    for (const raw of block.split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const kind: Run["kind"] = TABLE_ROW.test(l) ? "table" : BULLET.test(l) ? "ul" : NUMBERED.test(l) ? "ol" : "p";
      if (!cur || cur.kind !== kind) { cur = { kind, lines: [] }; runs.push(cur); }
      cur.lines.push(kind === "ul" ? l.replace(BULLET, "") : kind === "ol" ? l.replace(NUMBERED, "") : l);
    }
  }
  // A single overlong line reads as a wall of text: regroup it into 2–3 sentence paragraphs,
  // as the article body renderer does. Wording is unchanged.
  for (let i = runs.length - 1; i >= 0; i--) {
    const r = runs[i];
    if (r.kind !== "p" || r.lines.length !== 1 || r.lines[0].length <= LONG) continue;
    const groups = groupSentences(splitSentences(r.lines[0]));
    if (groups.length > 1) runs.splice(i, 1, ...groups.map((g) => ({ kind: "p" as const, lines: [g] })));
  }
  return (
    <div className={className || undefined}>
      {runs.map((r, i) => {
        const cls = [i ? gap : "", pClassName].filter(Boolean).join(" ") || undefined;
        if (r.kind === "table") {
          const rows = r.lines.filter((l) => !TABLE_SEP.test(l)).map(cells);
          const hasHead = r.lines.length > 1 && TABLE_SEP.test(r.lines[1]);
          const head = hasHead ? rows[0] : null;
          const body = hasHead ? rows.slice(1) : rows;
          return (
            <div key={i} className={[cls, "overflow-x-auto"].filter(Boolean).join(" ")}>
              <table className="w-full border-collapse text-left">
                {head && <thead><tr>{head.map((c, ci) => <th key={ci} className="border-b border-[#D9D9D9] py-1 pr-3 font-semibold">{inlineText(c)}</th>)}</tr></thead>}
                <tbody>{body.map((row, ri) => <tr key={ri}>{row.map((c, ci) => <td key={ci} className="border-b border-[#EEE] py-1 pr-3 align-top">{inlineText(c)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
        if (r.kind !== "p") {
          const List = r.kind;
          return <List key={i} className={[cls, r.kind === "ul" ? "list-disc" : "list-decimal", "pl-5 space-y-1"].filter(Boolean).join(" ")}>{r.lines.map((l, li) => <li key={li}>{inlineText(l)}</li>)}</List>;
        }
        return (
          <p key={i} className={cls}>
            {r.lines.map((l, li) => {
              const hd = /^#{1,6}\s+(.*)$/.exec(l);
              return <Fragment key={li}>{li > 0 && <br />}{hd ? <strong>{inlineText(hd[1])}</strong> : inlineText(l)}</Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}
