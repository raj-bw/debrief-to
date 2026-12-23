import { shouldSkip } from "./filters";
import { SOURCES } from "./sources";
import { resolveTown, publisherFeeds, DEFAULT_TOWN } from "./towns";
import { buildFeed } from "./feed";
import { bucketFor, townsLastRead, activeTowns, shelfList, shelfIndex, shelfStories, removeStories, removeShelves, ACTIVE_DAYS } from "./archive";
import { PER_SOURCE_PER_DAY, HOME_PER_DAY } from "./feed-caps";

/* ---- Tidying the archive, once a day ----
   The 33-day rule (trimAll) removes what is too old. These two remove what
   is still young enough but no use to anyone. Agreed with Raj, December
   2026. Both can be run dry (/api/health?tidy=1), which counts and
   removes nothing. */
const DAY = 86400000;

/* 1. Newsrooms nobody reads. A town leaves collection when no reader has
   opened it for 30 days. Its newsrooms' shelves stay a week more, in case
   someone comes back, then go. Before, they took 33 days to empty, for
   towns no one was opening: 8 of 23 MB on December 22.

   Any town still read (or read within that week) keeps its newsrooms,
   its region's included. So does a shelf something was filed on in the
   last week, whatever the town list says: a town being opened right now,
   for one. If the town list can't be read, nothing is removed. */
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
    && Date.parse(s.lastAdded) < now - UNREAD_KEEP_DAYS * DAY);   // no date: left for the 33-day rule
  const stories = gone.reduce((n, s) => n + s.stories, 0);
  if (!dryRun && gone.length) await removeShelves(gone.map((s) => s.bucket));
  return { newsrooms: gone.length, stories, names: gone.map((s) => s.label) };
}

/* 2. Stories no reader can see. A page shows at most 5 stories a day from a
   Toronto, Ontario or Canada newsroom and 15 from a local one, in every
   tab, so most of the rest of a busy day was stored for no one. Not all of
   it: a story over the limit can still be part of a card ("Also covered
   by..."), and taking those away cost a town's month some thirty stories
   when it was tried. So every town's month is put together, and only what
   is over the limit and has no part in any of them goes.

   Why not cut deeper for older days? Few readers can reach them (in This
   Month a story over a week old sits some 10 to 27 presses of "Show more"
   down), but search and the filters look through the whole month, and a
   weekly paper puts its whole issue out on one day. Five a day down to
   three would save about 0.1 MB.

   The last three days are left alone: they are still filling, and a story
   still in its newsroom's feed would only be filed again. Undated stories
   are never removed: filed again, they would come back as new. */
export const SETTLED_DAYS = 3;

const TORONTO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" });

/* Links of one shelf's stories past the limit. `stories`: { link, at,
   source, title, undated }. `feedOf(source)`: its newsroom, for the filters:
   a story they hide takes no place on the page, so it isn't counted, or
   removed (a rule can be relaxed later, as the events guides' was). */
export function pastLimits(stories, keep, feedOf, now = Date.now()) {
  const settled = TORONTO_DAY.format(now - SETTLED_DAYS * DAY);
  const count = new Map();
  const out = [];
  for (const s of [...stories].sort((a, b) => b.at - a.at)) {
    if (!Number.isFinite(s.at) || shouldSkip(feedOf(s.source) || { name: s.source }, s)) continue;
    const day = TORONTO_DAY.format(s.at);
    const key = `${s.source}|${day}`;
    const n = (count.get(key) || 0) + 1;
    count.set(key, n);
    if (n > keep && day < settled && !s.undated) out.push(s.link);
  }
  return out;
}

const keepFor = (bucket) => (bucket === "shared" ? PER_SOURCE_PER_DAY : HOME_PER_DAY);
let feedsByName = null;
export function newsroomNamed(name) {
  feedsByName ||= new Map([
    ...publisherFeeds().map((f) => { const n = f.name.replace(/^.*?\((.*)\)$/, "$1"); return [n, { ...f, name: n }]; }),
    ...SOURCES.map((s) => [s.name, s]),
  ]);
  return feedsByName.get(name);
}

// Links with a part in some town's month, and the shelves those months read
async function usedByPages(slugs) {
  const used = new Set();
  const shelves = new Set(["shared"]);
  for (const slug of slugs) {
    const { archiveOk } = await buildFeed({ townSlug: slug, rangeKey: "month", archiveOnly: true, used });
    if (!archiveOk) throw new Error("the archive stopped answering");
    const t = resolveTown(slug);
    for (const f of [...(t.feeds || []), ...(t.regionFeeds || [])]) shelves.add(bucketFor(f));
  }
  if (!used.size) throw new Error("the pages came out empty");
  return { used, shelves };
}

export async function tidyUnseen({ dryRun = false, now = Date.now(), towns = null } = {}) {
  const { used, shelves } = await usedByPages(towns || new Set([DEFAULT_TOWN, "toronto", ...(await activeTowns(now))]));
  let removed = 0;
  const byShelf = [];
  for (const { bucket, label } of await shelfList()) {
    if (!shelves.has(bucket)) continue;   // on no page now: tidyUnread's to judge
    const keep = keepFor(bucket);
    // The index alone says which days are over the limit; only those days'
    // stories are read in full
    const perDay = new Map();
    for (const row of await shelfIndex(bucket)) {
      const day = TORONTO_DAY.format(row.at);
      if (!perDay.has(day)) perDay.set(day, []);
      perDay.get(day).push(row);
    }
    const busy = [...perDay.values()].filter((rows) => rows.length > keep).flat();
    if (!busy.length) continue;
    const links = pastLimits(await shelfStories(bucket, busy), keep, newsroomNamed, now)
      .filter((link) => !used.has(link));
    if (!links.length) continue;
    if (!dryRun) await removeStories(bucket, links);
    removed += links.length;
    byShelf.push({ name: bucket === "shared" ? "Toronto, Ontario and Canada" : label, stories: links.length });
  }
  byShelf.sort((a, b) => b.stories - a.stories);
  return { stories: removed, most: byShelf.slice(0, 10) };
}

export async function tidyArchive(opts) {
  return { unread: await tidyUnread(opts), unseen: await tidyUnseen(opts) };
}
