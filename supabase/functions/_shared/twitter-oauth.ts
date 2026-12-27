// Shared OAuth 1.0a helper for posting to X. Extracted from hourly-tweet-poster
// so every tweet-posting function signs requests identically.

function percentEncode(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
}

function generateNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  const b = new Uint8Array(32); crypto.getRandomValues(b); for (let i = 0; i < 32; i++) out += chars.charAt(b[i] % chars.length);
  return out;
}

async function createOAuthSignature(
  method: string,
  url: string,
  oauthParams: Record<string, string>,
  consumerSecret: string,
  tokenSecret: string,
): Promise<string> {
  const sortedParams = Object.entries(oauthParams)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${percentEncode(k)}=${percentEncode(v)}`)
    .join("&");
  const base = `${method}&${percentEncode(url)}&${percentEncode(sortedParams)}`;
  const key = `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret)}`;
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(base));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

export interface TwitterCredentials {
  consumerKey: string;
  consumerSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

export function loadTwitterCredentials(): TwitterCredentials | null {
  const consumerKey = Deno.env.get("TWITTER_CONSUMER_KEY");
  const consumerSecret = Deno.env.get("TWITTER_CONSUMER_SECRET");
  const accessToken = Deno.env.get("TWITTER_ACCESS_TOKEN");
  const accessTokenSecret = Deno.env.get("TWITTER_ACCESS_TOKEN_SECRET");
  if (!consumerKey || !consumerSecret || !accessToken || !accessTokenSecret) return null;
  return { consumerKey, consumerSecret, accessToken, accessTokenSecret };
}

export interface PostTweetResult {
  ok: boolean;
  status: number;
  tweetId?: string;
  raw: unknown;
}

async function oauthHeader(method: string, url: string, creds: TwitterCredentials): Promise<string> {
  const baseUrl = url.split("?")[0];
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: creds.consumerKey,
    oauth_nonce: generateNonce(),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: creds.accessToken,
    oauth_version: "1.0",
  };
  const signature = await createOAuthSignature(method, baseUrl, oauthParams, creds.consumerSecret, creds.accessTokenSecret);
  return "OAuth " +
    Object.entries({ ...oauthParams, oauth_signature: signature })
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${percentEncode(k)}="${percentEncode(v)}"`)
      .join(", ");
}

export async function postTweet(
  text: string,
  creds: TwitterCredentials,
  opts?: { replyToId?: string },
): Promise<PostTweetResult> {
  const url = "https://api.x.com/2/tweets";
  const payload: Record<string, unknown> = { text };
  if (opts?.replyToId) payload.reply = { in_reply_to_tweet_id: opts.replyToId };
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { Authorization: await oauthHeader("POST", url, creds), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const raw = await resp.json().catch(() => ({}));
    const tweetId = (raw as any)?.data?.id ?? undefined;
    return { ok: resp.ok, status: resp.status, tweetId, raw };
  } catch (e) {
    return { ok: false, status: 0, raw: { error: (e as Error).message } };
  }
}

export async function deleteTweet(id: string, creds: TwitterCredentials): Promise<{ ok: boolean; status: number; raw: unknown }> {
  const url = `https://api.x.com/2/tweets/${id}`;
  try {
    const resp = await fetch(url, { method: "DELETE", headers: { Authorization: await oauthHeader("DELETE", url, creds) } });
    const raw = await resp.json().catch(() => ({}));
    return { ok: resp.ok && (raw as any)?.data?.deleted === true, status: resp.status, raw };
  } catch (e) {
    return { ok: false, status: 0, raw: { error: (e as Error).message } };
  }
}
