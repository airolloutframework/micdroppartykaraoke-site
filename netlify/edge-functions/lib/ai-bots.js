// AI bot table and classifiers for the AI crawler tracker. Copied from the spazai repo
// (netlify/edge-functions/lib/ai-bots.js): keep the two in step. Names were verified
//
// Classes:
//   training      crawls content that may be used to train generative models
//   search-index  builds a search or answer index
//   user-fetch    fetches a page because a person asked an assistant a question
//   other         identified AI-related crawler with another or unstated purpose
//
// Not counted, on purpose: Google-Extended and Applebot-Extended are robots.txt settings
// (opt-out tokens for AI training), not User-Agents. Google and Apple crawl with their normal
// Googlebot / Applebot agents and never send these names, so no request can match them.
// A User-Agent can be spoofed, so these are counts of claimed identities.

const TABLE = [
  // OpenAI
  ["GPTBot", "training"],
  ["OAI-SearchBot", "search-index"],
  ["ChatGPT-User", "user-fetch"],
  // Anthropic
  ["ClaudeBot", "training"],
  ["Claude-SearchBot", "search-index"],
  ["Claude-User", "user-fetch"],
  // Perplexity
  ["PerplexityBot", "search-index"],
  ["Perplexity-User", "user-fetch"],
  // Google (AI-related crawlers and user-triggered fetchers that carry their own token)
  ["Google-CloudVertexBot", "other"],
  ["GoogleOther", "other"],
  ["Google-GeminiNotebook", "user-fetch"],
  ["Google-Agent", "user-fetch"],
  // Meta
  ["meta-externalagent", "training"],
  ["meta-webindexer", "search-index"],
  ["meta-externalfetcher", "user-fetch"],
  // Amazon
  ["Amazonbot", "training"],
  ["Amzn-SearchBot", "search-index"],
  ["Amzn-User", "user-fetch"],
  // Mistral
  ["MistralAI-Training", "training"],
  ["MistralAI-Index", "search-index"],
  ["MistralAI-User", "user-fetch"],
  // Others
  ["DuckAssistBot", "user-fetch"],
  ["Applebot", "search-index"],
  ["CCBot", "training"],
  ["Bytespider", "training"], // ByteDance
];

// Longest token first, so a specific name always wins over a shorter one it contains.
const ORDERED = TABLE.map(([token, cls]) => ({ token, cls, needle: token.toLowerCase() })).sort(
  (a, b) => b.needle.length - a.needle.length
);

export const CLASSES = ["training", "search-index", "user-fetch", "other"];
export const KINDS = ["robots", "llms", "llms-full", "md", "api-json", "well-known", "feed", "mcp", "page", "other"];

// Returns { bot, cls } for a recognised AI User-Agent, otherwise null.
export function classifyBot(userAgent) {
  if (typeof userAgent !== "string" || !userAgent) return null;
  const ua = userAgent.toLowerCase();
  for (const b of ORDERED) if (ua.includes(b.needle)) return { bot: b.token, cls: b.cls };
  return null;
}

// True only for a name in the table (used to validate what the logger is sent).
export const isKnownBot = (name) => TABLE.some(([token]) => token === name);

// Maps a request path to a fixed "kind". The path itself is never stored, so an
// arbitrary or probing URL cannot add keys to the counters.
export function classifyPath(pathname) {
  const p = String(pathname || "").toLowerCase();
  if (p === "/robots.txt") return "robots";
  if (p === "/llms.txt") return "llms";
  if (p === "/llms-full.txt") return "llms-full";
  if (p.endsWith(".md")) return "md";
  if (p.startsWith("/api/") && p.endsWith(".json")) return "api-json";
  if (p.startsWith("/.well-known/")) return "well-known";
  if (p === "/sitemap.xml" || p.endsWith("/rss.xml") || p.endsWith("/feed.xml") || p.endsWith("/podcast.xml")) return "feed";
  if (p === "/mcp") return "mcp";
  const last = p.split("/").pop();
  if (!last.includes(".") || last.endsWith(".html")) return "page";
  return "other";
}
