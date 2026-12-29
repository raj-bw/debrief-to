/* ---- What readers see, town by town ----
   /api/health?towncheck=1&offset=0 builds the This Week page of 25 towns with
   the code readers get (feed.js), and lists what's on each town's own tab: from
   its own newsroom or its region's, how many stories, and which publishers
   didn't answer. &limit= for fewer towns.

   Read-only, and gentle: it reads as a search engine does, so no town joins
   collection and nothing is filed. A town already in collection is read from
   the archive. The others are shown as their first reader would see them, but
   each publisher is asked once, not once per town, and Metroland and Torstar's papers not at all: they turn the site away when
   asked often, and the hourly collection needs that allowance (feed.js calls
   it an error, so those towns say "not asked"). ---- */

import { pickerOptions, resolveTown } from "./towns";
import { councilSource } from "./councils";
import { buildArticles } from "./articles";
import { fetcherForRun, lineOf } from "./fetch-feed";
import { buildFeed } from "./feed";
import { activeTowns } from "./archive";
import { isBlotter } from "./filters";
import { RANGE_DAYS } from "./feed-caps";

const NOT_ASKED = "not asked (Metroland/Torstar)";
const TOWNS_AT_ONCE = 5;
const RUN_MS = 30 * 60 * 1000;

// Kept between batches, so a region's newsroom is asked once for all its towns
let run = null;
async function ask(src) {
  if (lineOf(src) === "blox") return { __error: src.name, message: NOT_ASKED };
  if (!run || Date.now() - run.at > RUN_MS) run = { at: Date.now(), fetch: fetcherForRun() };
  try {
    const { items } = await run.fetch(src);
    return buildArticles(src, items, { limit: 40 });
  } catch (err) {
    return { __error: src.name, message: err?.message || "failed" };
  }
}

// By region, so that neighbours, who share newsrooms, are checked together
export const townsToCheck = () => pickerOptions()
  .map((o) => ({ slug: o.slug, name: o.name, region: o.regionName || "" }))
  .sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name));

export async function checkTowns({ offset = 0, limit = 25 } = {}) {
  const all = townsToCheck();
  const batch = all.slice(offset, offset + limit);
  const active = new Set(await activeTowns().catch(() => []));
  const stories = [], at = new Map();          // each story once, however many towns show it
  const indexOf = (a) => {
    if (!at.has(a.link)) {
      at.set(a.link, stories.length);
      stories.push({ source: a.source, date: a.pubDate, title: a.title, link: a.link, about: String(a.description || "").slice(0, 160),
        ...(a.alsoCoveredBy ? { also: a.alsoCoveredBy } : {}), ...(isBlotter(a) ? { crime: true } : {}), ...(a.opinion ? { opinion: true } : {}) });
    }
    return at.get(a.link);
  };

  const towns = new Array(batch.length);
  const lane = (queue) => async () => {
    while (queue.length) {
      const i = queue.shift();
      const { slug, name, region } = batch[i];
      const town = resolveTown(slug);
      const council = councilSource(town.townName)?.system || null;
      try {
        const { body, archiveOk } = await buildFeed({ townSlug: slug, rangeKey: "week", crawler: true, ask, firstVisit: !active.has(slug) });
        const tab = slug === "toronto" ? "Toronto" : body.town.label;
        const isOld = (a) => Date.parse(a.pubDate) < Date.now() - (RANGE_DAYS.week + 1) * 86400000;
        const isLocal = (a) => a.sourcePlace === (slug === "toronto" ? "Toronto" : "home");
        towns[i] = {
          slug, name, region, tier: town.tier, council,
          newsrooms: town.feeds.map((f) => f.name),
          tab, usingRegion: body.town.usingRegion, collected: active.has(slug),
          page: body.articles.length,
          // From the tab's own newsrooms, then those other newsrooms wrote about the place
          local: body.articles.filter((a) => isLocal(a) && !isOld(a)).map(indexOf),
          // Nothing this week: the last stories shown in their place (feed.js)
          lastStories: body.articles.filter((a) => isLocal(a) && isOld(a)).map(indexOf),
          alsoOnTab: body.articles.filter((a) => !isLocal(a) && a.places.includes(tab)).map(indexOf),
          errors: body.errors,
          ...(archiveOk ? {} : { archive: "not answering" }),
        };
      } catch (err) {
        towns[i] = { slug, name, region, error: err?.message || "failed" };
      }
    }
  };
  const queue = batch.map((_, i) => i);
  await Promise.all(Array.from({ length: TOWNS_AT_ONCE }, lane(queue)));
  return { checkedAt: new Date().toISOString(), of: all.length, offset, next: offset + limit < all.length ? offset + limit : null, towns, stories };
}
