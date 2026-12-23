import { buildFeed, CRAWLER } from "../../lib/feed";
import { DEFAULT_TOWN } from "../../lib/towns";

/* The feed for one town and time range: see app/lib/feed.js for how it is
   put together. This route adds the caching around it. */

// Run this route on every request that reaches the server, and let Vercel's CDN
// hold a short-lived copy instead. (It used to be "force-static" + revalidate,
// which served weeks-old articles to the first visitor after a quiet stretch.)
export const dynamic = "force-dynamic";

// How long Vercel's CDN may reuse a copy of the feed. Each town and time
// range is a separate address, so each gets its own copy.
//   Today: fresh for 10 minutes, then up to 20 more while a new one is made.
//   This Week / This Month: 30 minutes, then up to an hour more — a week of
//   news barely changes in half an hour, and every copy reused is server
//   time saved.
const CDN_CACHE = {
  today: "public, s-maxage=600, stale-while-revalidate=1200",
  long: "public, s-maxage=1800, stale-while-revalidate=3600",
};

/* The finished page, kept for a few minutes on this server. The CDN keeps
   copies too, but each of its regions keeps its own, so the same town and
   tab can be asked for several times in a few minutes; this answers the
   repeats without doing the work again. */
const PAGE_MEMO = new Map();
const PAGE_MEMO_MS = { today: 4 * 60 * 1000, long: 12 * 60 * 1000 };

function respond(body, rangeKey) {
  return Response.json(body, {
    headers: {
      // Only Vercel's CDN reads this one.
      "Vercel-CDN-Cache-Control": rangeKey === "today" ? CDN_CACHE.today : CDN_CACHE.long,
      // Browsers: always check back with the server instead of reusing an old copy.
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const townSlug = searchParams.get("town") || DEFAULT_TOWN;
  const rangeKey = (searchParams.get("range") || "today").toLowerCase();

  const memoKey = `${townSlug.toLowerCase()}|${rangeKey}`;
  const memoHit = PAGE_MEMO.get(memoKey);
  if (memoHit && Date.now() - memoHit.at < PAGE_MEMO_MS[rangeKey === "today" ? "today" : "long"]) {
    return respond(memoHit.body, rangeKey);
  }

  // A reader's visit keeps the town in hourly collection (see activateTown).
  // A crawler's doesn't: it is shown the town's news like anyone, but with
  // a page for every town in the sitemap, one crawl would otherwise put
  // all 414 into collection. What it was shown isn't filed either.
  const crawler = CRAWLER.test(request.headers.get("user-agent") || "");
  const { body, archiveOk } = await buildFeed({ townSlug, rangeKey, crawler });
  const { articles } = body;

  // If every source failed, say so and don't let the CDN keep this empty result.
  if (articles.length === 0) {
    return Response.json(body, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  // Keep it only if it came from the archive as usual — a page patched
  // together from live fetches during an outage shouldn't be repeated.
  if (archiveOk) {
    PAGE_MEMO.set(memoKey, { at: Date.now(), body });
    if (PAGE_MEMO.size > 300) PAGE_MEMO.delete(PAGE_MEMO.keys().next().value);
  }
  return respond(body, rangeKey);
}
