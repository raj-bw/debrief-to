import { resolveTown, DEFAULT_TOWN } from "./towns";
import { topicsFor, placesFor, settleTopics, TOPIC_RULES_VERSION } from "./topics";
import { clusterStories, newestPerHeadline } from "./cluster";
import { archiveEnabled, readArticles, shelfSizes, bucketFor, activateTown, storeArticles } from "./archive";
import { SOURCES } from "./sources";
import { buildArticles } from "./articles";
// How a story is judged — what gets left out and what only gets labelled —
// lives in its own file, because those rules are published on the About page
// and deserve to be readable and testable on their own.
import { isBlotter, shouldSkip } from "./filters";
// RSS, WordPress API and the rest all come in through one door, shared with
// /api/health so that page tests exactly what readers depend on.
import { fetchItems } from "./fetch-feed";
import { withinDailyLimit, withinCrimeLimit, tabLimit, RANGE_DAYS } from "./feed-caps";

/* ---- The feed, put together ----
   What /api/feed answers, and what a page drawn on the server starts with
   (app/lib/initial-feed.js). The route adds the caching around it.

   archiveOnly: read the archive and nothing else. No publisher is asked,
   no town joins collection, nothing is filed. For pages drawn on the
   server, which search engines fetch too: a crawl of every town's page
   must never put every town into collection.

   ask, firstVisit: for the town check (app/lib/town-check.js), which asks each
   publisher once for all the towns it looks at, and shows what a town's first
   reader would get without putting the town into collection. ---- */

/* How many stories to take from each shelf. The standing sources share one
   shelf, so a month of them is a few thousand; the per-day caps below cut
   that to what's shown. */
const SHELF_LIMITS = { shared: 4000, default: 800 };

// How many articles any one source may contribute to a single fetch.
/* How many stories any one source may contribute before the date window is
   applied. This used to be 8, which for a daily paper is about half a day —
   so This Week and This Month quietly showed the same few hours as Today.
   Balance between newsrooms is kept later, by the per-day cap and fairShare,
   which see the dates; this cut can't. */
const PER_SOURCE_LIMIT = 40;

// How many of a quiet newsroom's last stories stand in for an empty tab
const LAST_STORIES = 6;

// The standing source list lives in app/lib/sources.js, shared with the collector.


async function fetchSource(src) {
  try {
    const got = await fetchItems(src);
    return buildArticles(src, got.items, { limit: PER_SOURCE_LIMIT });
  } catch (err) {
    console.warn(`[debrief.to] ${src.name} -> ${err?.message}`);
    return { __error: src.name, message: err?.message || "all candidate URLs failed" };
  }
}

/* ---- Keeping the feed digestible ----
   A newsroom posting every twenty minutes shouldn't drown out a weekly
   investigation. None of these rules judge an individual story: a daily limit
   per newsroom, a limit on crime-blotter items, and an order that gives every
   newsroom a turn before anyone gets a second slot. ---- */

// The daily limits themselves live in feed-caps.js, shared with the
// archive audit, which counts what they leave out.

// Give every newsroom a turn: the newest story from each, then second-newest
// from each, and so on. Within a round, newest first.
function fairShare(list) {
  const rank = new Map();
  const ranked = list.map((a) => {
    const n = (rank.get(a.source) || 0);
    rank.set(a.source, n + 1);
    return { a, round: n };
  });
  const ts = new Map(list.map((a) => [a, new Date(a.pubDate).getTime() || 0]));
  ranked.sort((x, y) => x.round - y.round || ts.get(y.a) - ts.get(x.a));
  return ranked.map((r) => r.a);
}

// Keep newest-first order, but never show more than two cards in a row from the
// same newsroom: if a third would follow, the next article from someone else is
// pulled up ahead of it.
function spreadOutSources(list, maxRun = 2) {
  for (let i = maxRun; i < list.length; i++) {
    const run = list.slice(i - maxRun, i);
    if (!run.every((a) => a.source === list[i].source)) continue;
    const swapWith = list.findIndex((a, j) => j > i && a.source !== list[i].source);
    if (swapWith === -1) break;
    const [moved] = list.splice(swapWith, 1);
    list.splice(i, 0, moved);
  }
  return list;
}


// Search engines, link previews and other automated readers
export const CRAWLER = /bot|crawl|spider|slurp|facebookexternalhit/i;

// Colours and places for articles coming back out of the archive, which stores
// neither (they'd only go stale if a source ever changed colour).
function rehydrate(a, colorBySource) {
  return {
    ...a,
    sourceColor: colorBySource.get(a.source) || "#6B665F",
    topics: Array.isArray(a.topics) ? a.topics : [],
    image: a.image || null,
  };
}

export async function buildFeed({ townSlug = DEFAULT_TOWN, rangeKey = "today", crawler = false, archiveOnly = false, ask = fetchSource, firstVisit = false } = {}) {
  const days = RANGE_DAYS[rangeKey] || 1;

  // The reader's local tab: their town if it has a publisher, otherwise the
  // region that covers it.
  const town = resolveTown(townSlug);
  let homePlace = town.label;
  let usingRegion = town.usingRegion;

  // The town's own publisher sits alongside the standing list.
  const townSources = (town.feeds || []).map((f) => ({ ...f, place: "home" }));
  const allSources = [...townSources, ...SOURCES];
  const colorBySource = new Map(allSources.map((s) => [s.name, s.color]));
  const windowStart = Date.now() - (days + 1) * 86400000;
  const townBuckets = townSources.map(bucketFor);

  /* ---- Where the stories come from ----
     Readers read from the archive. The collector visits every publisher
     every hour and files what it finds, so a page view is a database lookup
     rather than thirty publishers asked and thirty feeds parsed — about
     twenty times less server work, which is what keeps the site inside the
     free plan as readers arrive.

     Publishers are only asked directly in three cases:
       - the archive is down or not set up (the site must still work);
       - a town is being picked for the very first time (its shelf is empty
         until the next collector run, so fetch it now and file it);
       - a town's shelves are empty altogether (never collected — a new
         feed, or one that failed on its first visit). */
  const regionSources = (town.regionFeeds || [])
    .filter((f) => !townBuckets.includes(bucketFor(f)))
    .map((f) => ({ ...f, place: "home" }));
  const regionBuckets = regionSources.map(bucketFor);
  regionSources.forEach((s) => colorBySource.set(s.name, s.color));

  let archiveOk = archiveEnabled();
  let stored = { articles: [] };
  if (archiveOk) {
    /* The shared shelf (the standing newsrooms, every reader's) is read on
       its own, so its read is remembered for a few minutes (readArticles)
       and reused for every town in that time, rather than read again with
       each town's own shelves. A build reading every town's page reads it
       once. */
    const [shared, local] = await Promise.all([
      readArticles(["shared"], windowStart, SHELF_LIMITS),
      readArticles([...townBuckets, ...regionBuckets], windowStart, SHELF_LIMITS),
    ]);
    stored = { articles: [...shared.articles, ...local.articles], error: shared.error || local.error };
    if (stored.error) archiveOk = false;
  }

  const errors = [];
  const live = [];
  const fetchLive = async (sources) => {
    const results = await Promise.all(sources.map((s) => ask(s)));
    for (const r of results) {
      if (Array.isArray(r)) live.push(...r);
      else if (r?.__error) errors.push({ source: r.__error, message: r.message });
    }
  };

  let askedTownLive = false;     // publishers were asked directly for this town
  if (!archiveOk) {
    if (!archiveOnly) await fetchLive(allSources);
  } else {
    // A reader's visit keeps the town in hourly collection (see activateTown).
    // A crawler's doesn't: it is shown the town's news like anyone, but with
    // a page for every town in the sitemap, one crawl would otherwise put
    // all 414 into collection. What it was shown isn't filed either.
    // archiveOnly (a page drawn on the server) never does either.
    const isNew = town.label && townSources.length && !archiveOnly ? (crawler ? firstVisit : await activateTown(town.slug)) : false;
    const storedHome = stored.articles.some((a) => townBuckets.includes(a.bucket));
    let neverCollected = false;
    if (!isNew && townSources.length && !storedHome) {
      const sizes = await shelfSizes(townBuckets);
      neverCollected = sizes.every((n) => n === 0);
    }
    const sharedEmpty = !stored.articles.some((a) => a.bucket === "shared");
    const toFetch = [
      ...(isNew || neverCollected ? townSources : []),
      ...(sharedEmpty ? SOURCES : []),      // only before the collector's first run
    ];
    if (toFetch.length && !archiveOnly) await fetchLive(toFetch);
    askedTownLive = !archiveOnly && (isNew || neverCollected);
    // File what was just fetched for the town, so its shelf starts now.
    if (askedTownLive && !crawler) {
      await Promise.all(townSources.map((src, i) =>
        storeArticles(townBuckets[i], src.name, live.filter((a) => a.source === src.name)).catch(() => null)));
    }
  }

  /* Archived stories are re-tagged with today's rules, not the ones in force
     when they were saved — otherwise a rule change (a new chip, a wider
     topic) would only ever reach new stories. The same goes for what is left
     out: a story filed before a filter rule existed is checked against it
     again here, so a new rule takes effect at once instead of after 31
     days. Stories from the town's own shelves are the town's local news.
     "National" was the old name for the Canada place. */
  const homeBuckets = new Set(townBuckets);
  const regionSet = new Set(regionBuckets);
  const srcByName = new Map([...allSources, ...regionSources].map((s) => [s.name, s]));
  /* A newsroom taken off the standing list (The Conversation Canada, in
     December 2026) leaves the page at once, rather than as its stories
     on the shared shelf expire over 31 days. */
  const standingNames = new Set(SOURCES.map((s) => s.name));
  const stillWanted = (a) => {
    if (a.bucket === "shared" && !standingNames.has(a.source)) return false;
    const s = srcByName.get(a.source);
    return !s || !shouldSkip(s, a);
  };
  const retag = (a) => {
    const r = rehydrate(a, colorBySource);
    if (homeBuckets.has(a.bucket) || regionSet.has(a.bucket)) r.sourcePlace = "home";
    else if (r.sourcePlace === "National") r.sourcePlace = "Canada";
    // Re-tag only stories filed under older rules (see TOPIC_RULES_VERSION).
    if (a.tv !== TOPIC_RULES_VERSION) r.topics = settleTopics(r, [...new Set([...(r.topics || []), ...topicsFor(r, null)])]);
    delete r.tv;
    delete r.own;
    return r;
  };
  let older = stored.articles.filter((a) => !regionSet.has(a.bucket)).filter(stillWanted).map(retag);

  /* If the town's own publisher has nothing in this window, the region's
     publisher stands in, and the tab takes the region's name, because that
     is what the reader is actually getting. (A town with no publisher of its
     own is already set up this way by resolveTown.) */
  const inWindowAt = (a) => { const t = new Date(a.pubDate).getTime(); return !Number.isFinite(t) || t >= windowStart; };
  // (On a first visit the paper's last stories arrive with their dates, however old)
  const hasHome = () => [...live, ...older].some((a) => a.sourcePlace === "home" && inWindowAt(a));
  if (townSources.length && !usingRegion && !hasHome() && regionSources.length) {
    const fromShelf = stored.articles.filter((a) => regionSet.has(a.bucket)).filter(stillWanted).map(retag);
    if (fromShelf.length) older = older.concat(fromShelf);
    // Nothing on the region's shelf yet either: on a town's first visit (or
    // with the archive down) ask the region's publisher directly.
    else if (!archiveOnly && (!archiveOk || askedTownLive)) await fetchLive(regionSources);
    if (hasHome()) {
      homePlace = town.regionName;
      usingRegion = true;
    }
  }

  // Now that the local tab's name is settled, work out where each story belongs.
  for (const a of live) a.places = placesFor(a, a.sourcePlace, homePlace);
  for (const a of older) a.places = placesFor(a, a.sourcePlace, homePlace);

  // One article, one card: the live feed wins over the archived copy.
  const byLink = new Map();
  for (const a of older) if (a?.link) byLink.set(a.link, a);
  for (const a of live) if (a?.link) byLink.set(a.link, a);
  let articles = [...byLink.values()];

  /* ---- What "today" actually means ----
     Until now nothing was filtered by date: whatever a publisher's feed
     happened to be holding went into every view, so a weekly paper's
     three-week-old story sat in Today looking like news.

     Now the range means what it says. The window is the one the reader
     asked for, with a day's grace so a story filed late last night still
     counts as today's. A publisher that is quiet for a fortnight simply
     stops appearing in Today and shows up in This Week or This Month
     instead — which is the honest answer, and the reason it is worth
     carrying weeklies and small-town papers at all. ---- */
  const inWindow = (a) => {
    const t = new Date(a.pubDate).getTime();
    return Number.isFinite(t) ? t >= windowStart : true;   // undated: keep
  };
  const beyond = articles.filter((a) => !inWindow(a));
  articles = articles.filter(inWindow);

  /* Nothing on the reader's own tab in this window, not even from the region:
     a small paper between issues, or on its Christmas break (24 towns in the
     week of December 29, 2026). Its last few stories go along, and the page
     shows them, saying there's nothing new, instead of an empty tab
     (showingFallback in app/home.js). In every other view the page's own
     time filter leaves them out. */
  if (homePlace && days < RANGE_DAYS.month && !articles.some((a) => a.sourcePlace === "home")) {
    const newest = (list) => list.filter((a) => a.sourcePlace === "home").sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate)).slice(0, LAST_STORIES);
    let last = newest(beyond);
    if (!last.length && archiveOk && townBuckets.length) {
      const back = await readArticles(townBuckets, Date.now() - (RANGE_DAYS.month + 1) * 86400000, SHELF_LIMITS);
      last = newest(back.articles.filter(stillWanted).map(retag));
      for (const a of last) a.places = placesFor(a, a.sourcePlace, homePlace);
    }
    articles = articles.concat(last);
  }

  {
    const ts = new Map(articles.map((a) => [a, new Date(a.pubDate).getTime()]));
    const at = (a) => (Number.isFinite(ts.get(a)) ? ts.get(a) : -Infinity);   // undated last
    articles.sort((a, b) => at(b) - at(a));
  }

  // 0. a newsroom's recurring headline shows once, its newest edition
  articles = newestPerHeadline(articles);
  // 1. fold stories several newsrooms covered into a single card
  articles = clusterStories(articles);
  // 2. no newsroom gets more than its daily limit of stories; one several
  //    newsrooms carried always stays
  const folded = articles;
  articles = withinDailyLimit(articles, byLink);
  const inLimit = articles;
  // 3. crime items have a limit of their own: so many from the town's own
  //    newsrooms, and so many from everyone else
  articles = withinCrimeLimit(articles, isBlotter, byLink);
  const without = (list, kept) => { const k = new Set(kept); return list.filter((a) => !k.has(a)); };
  /* An Ontario or Canada newsroom's stories past its limit here that have room
     in its own tab (tabLimit). Sent apart from the rest, so nothing that reads
     `articles` shows them by mistake, a page opened before this among them;
     the page adds them when the reader picks that tab (app/home.js). Crime
     items have limits of their own, and aren't among them. */
  const tabOnly = without(withinDailyLimit(folded, byLink, tabLimit), inLimit).filter((a) => !isBlotter(a));
  // What the limits left out altogether, for /api/health?limits=1. Never sent to a reader.
  const leftOut = { dailyLimit: without(without(folded, inLimit), tabOnly), crimeLimit: without(inLimit, articles) };
  // 4. every newsroom gets a turn before anyone gets a second slot
  articles = fairShare(articles);
  spreadOutSources(articles);

  const body = {
    articles,
    tabOnly,
    errors,
    fetchedAt: new Date().toISOString(),
    sourceCount: allSources.length,
    town: {
      slug: town.slug,
      label: homePlace,
      townName: town.townName,
      regionName: town.regionName,
      usingRegion,
      hasLocal: Boolean(homePlace),
      // true when the town has a publisher on paper but it didn't answer today
      fellBackBecauseFeedFailed: usingRegion && !town.usingRegion,
    },
    range: rangeKey,
    // So the page can be honest about why a month view looks thin
    archive: { enabled: archiveEnabled(), stored: older.length },
  };

  return { body, archiveOk, leftOut };
}
