"use client";
import { useId, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Newsletter sign-up box for article pages (Zeb, 1 Jan 2027). Collects only the email and
 * posts to the existing SECURITY DEFINER RPC subscribe_newsletter, the same path the footer,
 * homepage and newsletter page use. A hidden honeypot field catches simple bots.
 */
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function ArticleNewsletterSignup() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trap) {
      // Honeypot filled: pretend success, store nothing.
      setState("done");
      setMsg("Thank you for signing up.");
      return;
    }
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value) || value.length > 254) {
      setState("error");
      setMsg("Please enter a valid email address.");
      return;
    }
    setState("saving");
    const { data, error } = await (supabase as any).rpc("subscribe_newsletter", {
      p_email: value,
      p_daily: true,
      p_weekly: true,
      p_source: "article",
    });
    if (error) {
      setState("error");
      setMsg("Sorry, we could not sign you up just now. Please try again.");
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    setState("done");
    setMsg(row?.status === "existing" ? "This address is already subscribed. Thank you." : "Thank you for signing up. Ghana's numbers will arrive in your inbox.");
    setEmail("");
  };

  return (
    <aside className="my-8 border border-[#D9D9D9] bg-[#F7F7F7] p-5" aria-labelledby={`${id}-heading`} data-article-newsletter="true">
      <h2 id={`${id}-heading`} className="font-headline text-xl font-bold text-[#121212] mb-1">Get Ghana's numbers in your inbox</h2>
      <p className="font-ui text-[14px] text-[#5B5B5B] mb-3">Sign up for the StatsGH newsletter with the figures behind the news from Ghana.</p>
      <form onSubmit={submit} noValidate aria-label="Newsletter sign-up">
        <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
          <label htmlFor={`${id}-website`}>Leave this field empty</label>
          <input id={`${id}-website`} type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <label htmlFor={`${id}-email`} className="sr-only">Email address</label>
          <input
            id={`${id}-email`}
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="flex-1 min-w-0 border border-[#D9D9D9] bg-white px-3 h-10 font-ui text-[14px]"
          />
          <button type="submit" disabled={state === "saving"} className="bg-[#E3120B] text-white font-ui text-[14px] font-semibold px-5 h-10 hover:bg-[#B30E08] disabled:opacity-60">
            {state === "saving" ? "Signing up…" : "Sign up"}
          </button>
        </div>
        {msg && (
          <p role="status" aria-live="polite" className={`mt-2 font-ui text-[13px] ${state === "error" ? "text-[#E3120B]" : "text-[#121212]"}`}>{msg}</p>
        )}
      </form>
    </aside>
  );
}
