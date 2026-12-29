/* ---- What the archive holds, and whether it's worth holding ----
   /api/health?shelves=1. The archive is a free 30 MB database, so every
   story in it should be one a reader can actually see. This goes through
   every shelf as stored and counts, per newsroom:

   - stories no reader can ever see: past a newsroom's daily limit on the
     page (feed-caps.js), older than the Month tab reaches, or left out by
     a filter rule written after they were filed. The limit is counted
     newsroom by newsroom, so a few of these do show: the ones another
     newsroom carried too;
   - stories that look like what the filters are meant to keep out (see
     filters.js): obituaries, video and audio clips, event listings,
     contests, round-ups, and for a CBC station, other desks' stories.
     These are only flagged, with examples, so a person can judge them;
     nothing is removed;
   - the same story stored on more than one shelf;
   - shelves collected for towns nobody has opened in a while.

   Read-only. Rules here describe the format of a post, never its subject,
   as in filters.js. ---- */

import { readAllShelves, townsLastRead, activeTowns, bucketFor, RETENTION_DAYS, memoryUsage } from "./archive";
import { SOURCES } from "./sources";
import { resolveTown, publisherFeeds, DEFAULT_TOWN } from "./towns";
import { shouldSkip, pathOf } from "./filters";
import { headlineKey } from "./cluster";
import { dailyLimit, tabLimit, HOME_PER_DAY, RANGE_DAYS, dayKey } from "./feed-caps";
import { buildFeed } from "./feed";

const DAY = 86400000;
const TORONTO_HOUR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "2-digit", hourCycle: "h23" });

/* Looks like something the filters mean to keep out. Each test reads the
   link and headline (and the summary, for death notices). */
const LOOKS_LIKE = {
  obituary: (a, p) => /\/(obituar(y|ies)|in-memoriam|deaths|death-notices|remembering)\//.test(p)
    || /^(in (loving )?memory of|obituary|death notice|celebration of life)\b/i.test(a.title || "")
    || /\b(passed away peacefully|predeceased by|survived by)\b/i.test(a.description || ""),
  videoOrAudio: (a, p) => /\/(player|video|videos|watch|podcasts?|audio|listen)\//.test(p),
  listings: (a, p) => /\/(events?|things-to-do|whats-on|calendar)\//.test(p)
    || /^(things (to do|happening)|what'?s on|events? (this|for the) (week|weekend))\b/i.test(a.title || ""),
  promotion: (a, p) => /\/(contests?|giveaways?|sponsored|partner|deals|promotions?)\//.test(p)
    || /\b(contest|giveaway|win tickets|presented by|partner content)\b/i.test(a.title || ""),
  roundup: (a) => /^(good morning|morning (brief|briefing|update)|newsletter|today'?s (top )?(headlines|stories)|the week (in review|that was)|week in review)\b/i.test(a.title || ""),
};

// A CBC station's own desk ("/news/canada/hamilton/"), read from its stories
function cbcDesk(stories) {
  const counts = new Map();
  for (const a of stories) {
    const m = pathOf(a.link).match(/^\/news\/canada\/([a-z-]+)\//);
    if (m) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
  }
  return [...counts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || null;
}

const kb = (n) => (n === null || n === undefined ? null : Math.round(n / 1024));
const short = (a) => ({ title: String(a.title || "").slice(0, 100), link: a.link, date: String(a.pubDate || "").slice(0, 10) });

export async function auditArchive({ examples = 3 } = {}) {
  const now = Date.now();
  const monthStart = now - (RANGE_DAYS.month + 1) * DAY;

  // Which towns each shelf is collected for, and the newsroom behind it
  const lastRead = await townsLastRead();
  const active = new Set([DEFAULT_TOWN, ...(await activeTowns(now))]);
  const shelfTowns = new Map();   // bucket -> [slug]
  const shelfSource = new Map();  // bucket -> feed
  for (const slug of active) {
    const t = resolveTown(slug);
    for (const f of [...(t.feeds || []), ...(t.regionFeeds || [])]) {
      const b = bucketFor(f);
      if (!shelfTowns.has(b)) shelfTowns.set(b, []);
      if (!shelfTowns.get(b).includes(t.slug || slug)) shelfTowns.get(b).push(t.slug || slug);
      if (!shelfSource.has(b)) shelfSource.set(b, f);
    }
  }
  // Shelves no active town uses any more: the newsroom still, from the registry
  for (const f of publisherFeeds()) {
    const b = bucketFor(f);
    if (!shelfSource.has(b)) shelfSource.set(b, { ...f, name: f.name.replace(/^.*\((.*)\)$/, "$1") });
  }
  const standingByName = new Map(SOURCES.map((s) => [s.name, s]));

  const byLink = new Map();       // link -> number of shelves
  const byHeadline = new Map();   // headline -> Set of shelves
  const reports = [];
  const fieldBytes = { title: 0, description: 0, image: 0, link: 0, other: 0, stories: 0, withImage: 0 };
  let measuredBytes = 0;

  const { shelves, measured } = await readAllShelves((shelf) => {
    const standing = shelf.bucket === "shared";
    const src = standing ? null : shelfSource.get(shelf.bucket) || { name: shelf.label || "unknown" };
    const towns = shelfTowns.get(shelf.bucket) || [];
    measuredBytes += shelf.bytes || 0;
    const lastOpened = towns.length ? Math.max(...towns.map((s) => lastRead.get(s) || 0)) : 0;

    // Per newsroom on this shelf (the standing shelf holds eighteen)
    const groups = new Map();
    for (const a of shelf.stories) {
      const name = a.source || shelf.label || "unknown";
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(a);
      byLink.set(a.link, (byLink.get(a.link) || 0) + 1);
      const h = headlineKey(a.title);
      if (h) {
        if (!byHeadline.has(h)) byHeadline.set(h, new Set());
        byHeadline.get(h).add(shelf.bucket);
      }
      fieldBytes.stories++;
      fieldBytes.title += (a.title || "").length;
      fieldBytes.description += (a.description || "").length;
      fieldBytes.image += (a.image || "").length;
      fieldBytes.link += a.link.length * 2;
      if (a.image) fieldBytes.withImage++;
      fieldBytes.other += Math.max(0, a.size - a.link.length * 2 - (a.title || "").length - (a.description || "").length - (a.image || "").length);
    }

    for (const [name, list] of groups) {
      const feed = standing ? standingByName.get(name) || { name } : src;
      // Taken off the standing list: on the shelf until it expires, never shown
      const removed = standing && !standingByName.has(name);
      const cap = standing ? dailyLimit(feed.place) : HOME_PER_DAY;
      // Newest first, as the page caps them
      list.sort((x, y) => new Date(y.pubDate) - new Date(x.pubDate));
      const perDay = new Map();
      const never = { pastDailyLimit: 0, olderThanMonth: 0, filteredNow: 0 };
      let neverBytes = 0;
      const junk = {};
      const desk = /^CBC /.test(name) && !standing ? cbcDesk(list) : null;
      for (const a of list) {
        const t = new Date(a.pubDate).getTime();
        let why = null;
        if (removed || shouldSkip(feed, a)) why = "filteredNow";
        else if (Number.isFinite(t) && t < monthStart) why = "olderThanMonth";
        else {
          const k = dayKey(a.pubDate);
          const n = (perDay.get(k) || 0) + 1;
          perDay.set(k, n);
          if (n > cap) why = "pastDailyLimit";
        }
        if (why) { never[why]++; neverBytes += a.size; }
        const p = pathOf(a.link);
        const flags = Object.entries(LOOKS_LIKE).filter(([, test]) => test(a, p)).map(([k]) => k);
        if (desk && !p.startsWith(`/news/canada/${desk}/`)) flags.push("otherCbcDesk");
        for (const f of flags) {
          junk[f] = junk[f] || { stories: 0, examples: [] };
          junk[f].stories++;
          if (junk[f].examples.length < examples) junk[f].examples.push(short(a));
        }
      }
      const days = Math.max(1, Math.min(RETENTION_DAYS, Math.ceil((now - Math.min(...list.map((a) => new Date(a.pubDate).getTime()).filter(Number.isFinite), now)) / DAY)));
      reports.push({
        name,
        shelf: standing ? "Toronto, Ontario and Canada (shared)" : shelf.bucket,
        kind: removed ? "no longer collected" : standing ? "standing" : towns.length ? "local" : "no longer collected",
        towns: standing ? "everyone" : towns,
        lastOpenedDaysAgo: standing ? 0 : lastOpened ? Math.floor((now - lastOpened) / DAY) : null,
        stories: list.length,
        perDay: +(list.length / days).toFixed(1),
        dailyLimit: cap,
        kb: kb(list.reduce((n, a) => n + a.size, 0)),
        shelfKb: standing ? null : kb(shelf.bytes),
        neverShown: { ...never, total: never.pastDailyLimit + never.olderThanMonth + never.filteredNow, kb: kb(neverBytes) },
        looksLike: junk,
        ...(desk ? { cbcDesk: desk } : {}),
      });
    }
  });

  // The same story on more than one shelf
  let sameLink = 0, sameHeadline = 0;
  for (const n of byLink.values()) if (n > 1) sameLink += n - 1;
  for (const set of byHeadline.values()) if (set.size > 1) sameHeadline += set.size - 1;

  reports.sort((x, y) => (y.kb || 0) - (x.kb || 0));
  const sum = (f) => reports.reduce((n, r) => n + f(r), 0);
  const looksLike = {};
  for (const r of reports) for (const [k, v] of Object.entries(r.looksLike)) looksLike[k] = (looksLike[k] || 0) + v.stories;
  const notReadFor = (d) => reports.filter((r) => r.kind === "local" && r.lastOpenedDaysAgo !== null && r.lastOpenedDaysAgo >= d);
  const n = fieldBytes.stories || 1;

  return {
    measuredAt: new Date(now).toISOString(),
    database: await memoryUsage(),
    note: "kb is each newsroom's stories as stored (text only); shelfKb is what the database reports for the whole shelf, overhead included.",
    totals: {
      shelves,
      newsrooms: reports.length,
      stories: sum((r) => r.stories),
      kb: sum((r) => r.kb || 0),
      // What the database itself reports for every shelf, overhead included
      measuredShelvesKb: measured ? kb(measuredBytes) : null,
      neverShown: {
        pastDailyLimit: sum((r) => r.neverShown.pastDailyLimit),
        olderThanMonth: sum((r) => r.neverShown.olderThanMonth),
        filteredNow: sum((r) => r.neverShown.filteredNow),
        kb: sum((r) => r.neverShown.kb || 0),
      },
      looksLike,
      storedTwice: { sameLink, sameHeadlineOnAnotherShelf: sameHeadline },
      noLongerCollected: { newsrooms: reports.filter((r) => r.kind === "no longer collected").length, kb: sum((r) => (r.kind === "no longer collected" ? r.kb || 0 : 0)) },
      localNotOpenedFor7Days: { newsrooms: notReadFor(7).length, kb: notReadFor(7).reduce((s, r) => s + (r.kb || 0), 0) },
      localNotOpenedFor14Days: { newsrooms: notReadFor(14).length, kb: notReadFor(14).reduce((s, r) => s + (r.kb || 0), 0) },
    },
    perStory: {
      bytes: Math.round((fieldBytes.title + fieldBytes.description + fieldBytes.image + fieldBytes.link + fieldBytes.other) / n),
      title: Math.round(fieldBytes.title / n),
      description: Math.round(fieldBytes.description / n),
      image: Math.round(fieldBytes.image / n),
      linkTwice: Math.round(fieldBytes.link / n),
      everythingElse: Math.round(fieldBytes.other / n),
      withImagePercent: Math.round((fieldBytes.withImage / n) * 100),
    },
    newsrooms: reports,
  };
}

/* ---- What the daily limits keep off a page ----
   /api/health?limits=1, and &town= for a town other than Toronto. The
   limits count, they don't judge: a newsroom's newest stories stay and its
   oldest of the day go, whatever they're about. So this lists every story
   they hid, by headline, for a person to read through.

   Two weeks back: a hidden story older than that has been tidied away
   (tidy.js). Reads the archive only; opens no town. */
export async function limitsReport({ townSlug = "toronto", days = 14, now = Date.now() } = {}) {
  const { body, archiveOk, leftOut } = await buildFeed({ townSlug, rangeKey: "month", archiveOnly: true });
  if (!archiveOk) throw new Error("the archive stopped answering");
  const recent = (a) => Date.parse(a.pubDate) >= now - days * DAY;
  const shown = body.articles.filter(recent), tabOnly = body.tabOnly.filter(recent);
  const over = leftOut.dailyLimit.filter(recent), crime = leftOut.crimeLimit.filter(recent);
  const morning = (a) => Number(TORONTO_HOUR.format(new Date(a.pubDate))) < 9;
  const line = (a) => ({ day: dayKey(a.pubDate), source: a.source, title: a.title, link: a.link,
    ...(morning(a) ? { morning: true } : {}), ...(a.alsoCoveredBy ? { alsoCoveredBy: a.alsoCoveredBy } : {}) });

  const newsrooms = new Map();
  for (const [list, key] of [[shown, "shown"], [tabOnly, "onlyInItsTab"], [over, "hidden"]]) for (const a of list) {
    if (!newsrooms.has(a.source)) newsrooms.set(a.source, { name: a.source, dailyLimit: dailyLimit(a.sourcePlace), inItsTab: tabLimit(a.sourcePlace), shown: 0, onlyInItsTab: 0, hidden: 0, hiddenMorning: 0 });
    const r = newsrooms.get(a.source);
    r[key]++;
    if (key === "hidden" && morning(a)) r.hiddenMorning++;
  }
  return {
    measuredAt: new Date(now).toISOString(),
    town: body.town.slug,
    days,
    totals: { shown: shown.length, onlyInTheirTab: tabOnly.length, hiddenByDailyLimit: over.length, ofThoseMorning: over.filter(morning).length, hiddenByCrimeLimit: crime.length },
    newsrooms: [...newsrooms.values()].filter((r) => r.hidden || r.onlyInItsTab).sort((x, y) => y.hidden - x.hidden || y.onlyInItsTab - x.onlyInItsTab),
    hiddenByDailyLimit: over.map(line),
    hiddenByCrimeLimit: crime.map(line),
  };
}
