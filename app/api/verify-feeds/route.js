import Parser from "rss-parser";
import CANDIDATES from "../../lib/candidate-publishers.json";
import { takeTurn } from "../../lib/archive";

/* ---- Turning a list of publications into a list of feeds ----
   Raj's research maps 370 Ontario municipalities to the newsrooms that cover
   them, but it gives homepages, not RSS feeds — and a homepage existing tells
   us nothing about whether there is a feed we can read.

   We learned this the hard way with the Village Media towns: a pattern that
   looked obviously right, where two of eighteen still failed for reasons no
   amount of reasoning would have surfaced (ottawamatters.com turned out to be
   a Rogers site with no such feed; kitchenertoday.com later moved to CityNews).

   So nothing goes into the source list until it has answered. This route does
   the asking, from Vercel, where the publishers will actually talk to us.

     /api/verify-feeds              first batch
     /api/verify-feeds?offset=10    the next one
     /api/verify-feeds?limit=15     bigger bites

   It is read-only and changes nothing. Work through the batches, keep what
   answers, and discard the rest. ---- */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The paths a publisher is most likely to serve a feed from, cheapest first.
/* The paths a publisher is most likely to serve a feed from, cheapest first.

   The last one is the lesson from the Metroland sweep. Every Metroland
   portal answered 404 or served HTML on all of the obvious paths, and the
   whole chain — twelve regional portals, most of southern Ontario outside
   the Village Media towns — was written off as feedless. They run on BLOX,
   which will hand back a search result as RSS, and that feed is complete
   and current. A chain is not feedless until the platform it runs on has
   been asked in the way that platform answers. */
const FEED_PATHS = [
  "/feed",
  "/rss",
  "/feed/",
  "/rss.xml",
  "/local/feed",
  "/index.xml",
  "/search/?f=rss&t=article&c=news*&l=30&s=start_time&sd=desc",
];

const parser = new Parser({
  timeout: 5000,
  headers: {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "application/rss+xml, application/xml, text/xml, */*",
  },
});

async function probe(candidate) {
  const base = candidate.url.replace(/\/+$/, "");
  const tried = [];
  // A candidate can name its feed outright (CBC's local stations, The
  // Conversation): that address is tried first, then the usual paths.
  const urls = [...(candidate.feed ? [candidate.feed] : []), ...FEED_PATHS.map((path) => base + path)];
  for (const url of urls) {
    const path = url.startsWith(base) ? url.slice(base.length) || "/" : url;
    try {
      const feed = await parser.parseURL(url);
      const items = feed.items || [];
      if (items.length === 0) { tried.push(`${path}: empty`); continue; }
      const newest = items[0]?.isoDate || items[0]?.pubDate || null;
      return {
        name: candidate.name,
        domain: candidate.domain,
        scope: candidate.scope,
        servesCount: candidate.servesCount,
        ok: true,
        tried,
        feedUrl: url,
        items: items.length,
        newest,
        // How much it publishes, and what: enough to judge it by
        lastWeek: items.filter((it) => Date.now() - new Date(it.isoDate || it.pubDate) < 7 * 86400000).length,
        latest: items.slice(0, 8).map((it) => ({ title: it.title, date: (it.isoDate || it.pubDate || "").slice(0, 10), by: it.creator || undefined, link: it.link })),
        daysSinceNewest: newest ? Math.floor((Date.now() - new Date(newest)) / 86400000) : null,
        // A feed that answers but stopped publishing months ago is its own
        // kind of broken, so the verdict says so rather than just "ok".
        /* A weekly paper is not a broken one. Anything inside thirty days is
           worth carrying — it will simply appear in This Week or This Month
           rather than in Today, which is where a reader would look for it
           anyway. Past thirty days the paper has stopped, and we say so. */
        verdict: !newest ? "undated"
          : (Date.now() - new Date(newest)) / 86400000 > 30 ? "stale"
          : (Date.now() - new Date(newest)) / 86400000 > 7 ? "monthly"
          : "good",
      };
    } catch (err) {
      tried.push(`${path}: ${(err?.message || "failed").slice(0, 60)}`);
    }
  }
  return { name: candidate.name, domain: candidate.domain, scope: candidate.scope, servesCount: candidate.servesCount, ok: false, tried };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const offset = Math.max(0, parseInt(searchParams.get("offset") || "0", 10) || 0);
  const limit = Math.min(20, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));
  // "town" | "regional" | "independent" | "cbc" | "ontario" | omit for all
  const scope = searchParams.get("scope");

  const pool = scope ? CANDIDATES.filter((c) => c.scope === scope) : CANDIDATES;
  const batch = pool.slice(offset, offset + limit);

  // Up to 140 requests to publishers per batch, so without the secret one
  // batch every 30 seconds (see takeTurn in the archive).
  const secret = process.env.CRON_SECRET;
  const trusted = secret && request.headers.get("authorization") === `Bearer ${secret}`;
  if (batch.length && !trusted && !(await takeTurn("verify-feeds", 30 * 1000))) {
    return Response.json(
      { ok: false, error: "A batch ran in the last 30 seconds. Try again shortly." },
      { status: 429, headers: { "Retry-After": "30", "Cache-Control": "no-store" } },
    );
  }

  const results = await Promise.all(batch.map(probe));

  // "Keep" is the thirty-day bar, not the seven-day one: a weekly counts.
  const good = results.filter((r) => r.ok && (r.verdict === "good" || r.verdict === "monthly"));
  const stale = results.filter((r) => r.ok && r.verdict === "stale");
  const failed = results.filter((r) => !r.ok);

  if (searchParams.get("format") === "text") {
    const lines = results.map((r) =>
      r.ok
        ? `OK|${r.name}|${r.feedUrl}|items=${r.items}|days=${r.daysSinceNewest ?? "?"}|${r.verdict}|${r.scope}|serves=${r.servesCount}`
        : `NO|${r.name}|${r.domain}`
    );
    const done = offset + batch.length;
    lines.push(`--- ${offset}-${done - 1} of ${pool.length} | ${good.length} good, ${stale.length} stale, ${failed.length} none`);
    lines.push(done < pool.length ? `NEXT offset=${done}` : "NEXT none");
    return new Response(lines.join("\n"), {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  return Response.json({
    batch: { offset, limit, returned: batch.length, totalInScope: pool.length },
    next: offset + batch.length < pool.length
      ? `/api/verify-feeds?offset=${offset + batch.length}&limit=${limit}${scope ? `&scope=${scope}` : ""}`
      : null,
    summary: `${good.length} good, ${stale.length} stale, ${failed.length} no feed found`,
    // Ready to paste into the source list
    good: good.map((r) => ({ name: r.name, feedUrl: r.feedUrl, items: r.items, lastWeek: r.lastWeek, latest: r.latest, scope: r.scope, serves: r.servesCount, ...(r.tried.length ? { tried: r.tried } : {}) })),
    stale: stale.map((r) => ({ name: r.name, feedUrl: r.feedUrl, daysSinceNewest: r.daysSinceNewest })),
    failed: failed.map((r) => ({ name: r.name, domain: r.domain, tried: r.tried })),
  }, { headers: { "Cache-Control": "no-store" } });
}
