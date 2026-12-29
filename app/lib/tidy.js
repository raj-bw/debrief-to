import { resolveTown, DEFAULT_TOWN } from "./towns";
import { buildFeed } from "./feed";
import { bucketFor, townsLastRead, activeTowns, shelfList, shelfIndex, shelfStories, removeStories, removeShelves, ACTIVE_DAYS, RETENTION_DAYS } from "./archive";

/* ---- Tidying the archive, once a day ----
   The 31-day rule (trimAll) removes what is too old. These two remove what
   is still young enough but no use to anyone. Agreed with Raj, December
   2026. Both can be run dry (/api/health?tidy=1), which counts and
   removes nothing. */
const DAY = 86400000;

/* 1. Newsrooms nobody reads. A town leaves collection when no reader has
   opened it for 30 days. Its newsrooms' shelves stay a week more, in case
   someone comes back, then go. Before, they took a month to empty, for
   towns no one was opening: 8 of 23 MB on December 22.

   Any town still read (or read within that week) keeps its newsrooms,
   its region's included. So does a shelf something was filed on in the
   last week, whatever the town list says: a town being opened right now,
   for one. If the town list can't be read, nothing is removed.

   A reader who opens such a town later switches it back on: its newsrooms
   are asked at once, then hourly, and a month builds up again. */
export const UNREAD_KEEP_DAYS = 7;

export async function tidyUnread({ dryRun = false, now = Date.now() } = {}) {
  const lastRead = await townsLastRead();           // throws if the archive is down
  if (!lastRead.size) return { newsrooms: 0, stories: 0, skipped: "no list of towns" };
  const since = now - (ACTIVE_DAYS + UNREAD_KEEP_DAYS) * DAY;
  const keep = new Set(["shared"]);
  for (const slug of [DEFAULT_TOWN, ...[...lastRead].filter(([, at]) => at >= since).map(([s]) => s)]) {
    const t = resolveTown(slug);
    for (const f of [...(t.feeds || []), ...(t.regionFeeds || [])]) keep.add(bucketFor(f));
  }
  const gone = (await shelfList()).filter((s) => !keep.has(s.bucket)
    && Date.parse(s.lastAdded) < now - UNREAD_KEEP_DAYS * DAY);   // no date: left for the 31-day rule
  const stories = gone.reduce((n, s) => n + s.stories, 0);
  if (!dryRun && gone.length) await removeShelves(gone.map((s) => s.bucket));
  return { newsrooms: gone.length, stories, names: gone.map((s) => s.label) };
}

/* 2. Stories nobody would scroll to. This Month shows 24 stories, and 24
   more each time "Show more" is pressed. A story over two weeks old goes
   when it takes more than this many presses to reach in every tab of every
   town someone reads.

   Twenty presses, 504 stories, is about three and a half weeks of the
   busiest tab, Toronto. It was fifteen until December 25, 2026, which was
   as far back while a Toronto newsroom showed 5 stories a day; at 8
   (feed-caps.js) fifteen reached 18 days. Raj left the number to this
   measurement, and chose the two weeks: nothing younger goes, however deep
   it is.

   Every tab counts, not only the unfiltered list, because a weekly paper's
   issue or a small town's few stories sit deep in that list and at the top
   of their own tab. A story folded into a card goes with its card.

   Undated stories are never removed: still in their newsroom's feed, they
   would be filed again as new. */
export const MONTH_PRESSES = 20;
export const LEAVE_ALONE_DAYS = 14;
const PAGE = 24;                        // PAGE_SIZE in app/home.js

// Links a reader could get to on this page, in any one tab
export function withinReach(articles, now = Date.now(), presses = MONTH_PRESSES, tabOnly = []) {
  const most = PAGE * (presses + 1);
  const inTab = new Map();
  const reach = new Set();
  for (const a of articles) {
    // The page leaves these out of This Month (filterByTime in app/home.js)
    if (Date.parse(a.pubDate) < now - RETENTION_DAYS * DAY) continue;
    let near = false;
    for (const tab of ["", ...(a.places || []), ...(a.topics || [])]) {
      const n = (inTab.get(tab) || 0) + 1;
      inTab.set(tab, n);
      if (n <= most) near = true;
    }
    if (near) for (const link of [a.link, a.republishedLink, ...(a.alsoLinks || []).map((x) => x.link)]) if (link) reach.add(link);
  }
  // The stories only their newsroom's own tab shows (feed.js), in that tab
  for (const a of tabOnly) {
    if (Date.parse(a.pubDate) < now - RETENTION_DAYS * DAY) continue;
    const n = (inTab.get(a.sourcePlace) || 0) + 1;
    inTab.set(a.sourcePlace, n);
    if (n <= most) reach.add(a.link);
  }
  return reach;
}

export async function tidyDeep({ dryRun = false, now = Date.now(), towns = null, presses = MONTH_PRESSES } = {}) {
  const reach = new Set();
  const shelves = new Set(["shared"]);
  for (const slug of towns || new Set([DEFAULT_TOWN, "toronto", ...(await activeTowns(now))])) {
    const { body, archiveOk } = await buildFeed({ townSlug: slug, rangeKey: "month", archiveOnly: true });
    if (!archiveOk) throw new Error("the archive stopped answering");
    for (const link of withinReach(body.articles, now, presses, body.tabOnly)) reach.add(link);
    const t = resolveTown(slug);
    for (const f of [...(t.feeds || []), ...(t.regionFeeds || [])]) shelves.add(bucketFor(f));
  }
  if (!reach.size) throw new Error("the pages came out empty");

  let removed = 0;
  const byShelf = [];
  for (const { bucket, label } of await shelfList()) {
    if (!shelves.has(bucket)) continue;            // on no page now: tidyUnread's to judge
    const rows = await shelfIndex(bucket);
    // A region's newsroom standing by for a town whose own is publishing: on
    // no page today, but it may be needed tomorrow
    if (!rows.some((r) => reach.has(r.link))) continue;
    const deep = rows.filter((r) => r.at < now - LEAVE_ALONE_DAYS * DAY && !reach.has(r.link));
    if (!deep.length) continue;
    const links = (await shelfStories(bucket, deep)).filter((s) => !s.undated).map((s) => s.link);
    if (!links.length) continue;
    if (!dryRun) await removeStories(bucket, links);
    removed += links.length;
    byShelf.push({ name: bucket === "shared" ? "Toronto, Ontario and Canada" : label, stories: links.length });
  }
  byShelf.sort((a, b) => b.stories - a.stories);
  return { stories: removed, most: byShelf.slice(0, 10) };
}

export async function tidyArchive(opts) {
  return { unread: await tidyUnread(opts), deep: await tidyDeep(opts) };
}
