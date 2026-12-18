// AI crawler tracker for MicDrop Party Karaoke. Counts requests whose User-Agent claims to be a known AI
// crawler or AI user-fetcher, per UTC day, in this site's own Netlify Blobs store. The
// telemetry dashboard on spazai.com reads the counts from here (cross-site, read-only).
//
// Pass-through: the response is never changed, blocked or delayed. Ordinary traffic costs
// one substring scan; a matching hit is written after the response, via waitUntil, and any
// error is swallowed. onError "bypass" means a crash in this function still serves the page.
//
// Privacy: only three things are stored: a bot name from a fixed table, its class and a path
// KIND from a fixed list (e.g. "page", "llms", "robots"). Never the User-Agent string, IP
// address, path, query string, cookies or any other request data.
//
// Storage (same shape as spazai's log-bot-hit, so the dashboard reads every site the same way):
//   store "telemetry", key "ai-crawlers__micdrop":
//   { updatedAt, days: { "YYYY-MM-DD": { date, total, bots, classes, kinds, matrix } }, points }
// 90 days kept. Counting is read-modify-write, so simultaneous hits can lose a count: a
// directional signal, not exact accounting. A User-Agent can be spoofed: these are claims.

import { getStore } from "@netlify/blobs";
import { classifyBot, classifyPath } from "./lib/ai-bots.js";

const SITE_KEY = "micdrop"; // must match the site's key in spazai's netlify/functions/_shared/sites.mjs
const RETAIN_DAYS = 90;

const inc = (o, k) => {
  o[k] = (o[k] || 0) + 1;
};

async function record(bot, cls, kind) {
  const store = getStore({ name: "telemetry", consistency: "strong" });
  const key = `ai-crawlers__${SITE_KEY}`;
  const date = new Date().toISOString().slice(0, 10);
  const existing = (await store.get(key, { type: "json" })) || { days: {} };
  const days = existing.days || {};
  const d = (days[date] = days[date] || { date, total: 0, bots: {}, classes: {}, kinds: {}, matrix: {} });
  d.total += 1;
  inc(d.bots, bot);
  inc(d.classes, cls);
  inc(d.kinds, kind);
  inc(d.matrix, `${bot}|${kind}`);
  const cutoff = new Date(Date.now() - RETAIN_DAYS * 86400000).toISOString().slice(0, 10);
  for (const k of Object.keys(days)) if (k < cutoff) delete days[k];
  await store.setJSON(key, {
    updatedAt: new Date().toISOString(),
    days,
    points: Object.values(days)
      .map((x) => ({ date: x.date, hits: x.total }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  });
}

export default async (request, context) => {
  try {
    const hit = classifyBot(request.headers.get("user-agent"));
    if (hit) {
      const kind = classifyPath(new URL(request.url).pathname);
      context.waitUntil(record(hit.bot, hit.cls, kind).catch(() => {}));
    }
  } catch {
    // Fail open: tracking must never affect the response.
  }
  return context.next();
};

export const config = {
  path: "/*",
  method: ["GET", "HEAD"],
  onError: "bypass",
  excludedPath: ["/.netlify/*"],
};
