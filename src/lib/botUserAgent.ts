// Known automated clients that execute JavaScript and would otherwise be counted
// as readers in Google Analytics and in article_views / most-read.
// This only stops measurement. It does not block the request, so search engines
// and AI crawlers can still read the site.
const BOT_UA = /bot\b|bot\/|spider|crawl|slurp|headless|meta-webindexer|meta-external|facebookexternalhit|bytespider|gptbot|chatgpt|oai-searchbot|claudebot|anthropic|perplexity|amazonbot|applebot|bingpreview|google-inspectiontool|googleother|apis-google|mediapartners|duckduckbot|yandex|baidu|semrush|ahrefs|dotbot|mj12bot|petalbot|ccbot|dataforseo|serpstat|screaming frog|phantomjs|puppeteer|playwright|selenium|webdriver/i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua || !ua.trim()) return true;
  return BOT_UA.test(ua);
}

export function isAutomatedBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return true;
  return isBotUserAgent(navigator.userAgent);
}
