import { SOURCES } from "../../lib/sources";
import { publisherFeeds } from "../../lib/towns";
import { tidyArchive } from "../../lib/tidy";
// The same door the live feed uses, so a green light here means readers get it.
import { fetchItems, lineOf } from "../../lib/fetch-feed";
import { archiveStats, takeTurn, getState, setState } from "../../lib/archive";
import { republishedFrom } from "../../lib/republished";
import { creditedToAgency } from "../../lib/agency";
import { buildArticles } from "../../lib/articles";
import { auditArchive, limitsReport } from "../../lib/audit";
import { checkPictures } from "../../lib/picture-check";
import { checkDoors } from "../../lib/door-check";
import { checkTowns } from "../../lib/town-check";

// "Kingston (Kingstonist)" is Kingstonist, as far as the filters are concerned
const asSource = (feed) => ({ ...feed, name: feed.name.replace(/^.*\((.*)\)$/, "$1") });

/* ---- Is everything still answering? ----
   Feeds break quietly. A newsroom redesigns its site, a feed URL moves, a
   publisher starts refusing robots, and the only symptom is a tab that slowly
   goes empty. This page says plainly which feeds answered and which didn't.

   Visit /api/health for the standing sources, or /api/health?towns=1 to check
   every town in the registry. A town whose feed fails is not broken from a
   reader's point of view — it just falls back to its region — but this is how
   you find out that it happened. ---- */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/* Checking fairly. A health check that asks every publisher in the same
   instant gets refused by the ones that rate-limit, and then reports them as
   broken. So it checks a few at a time, puts Metroland and Torstar's papers
   and the papers read through a WordPress API (Postmedia's) in lanes of
   their own where fetch-feed spaces them out, and waits out a 429 before
   judging. If the time runs out, anything not reached is listed as not
   checked rather than failing. */
const CONCURRENCY = 6;
const BUDGET_MS = 240 * 1000;
const HEALTH_GAP_MS = 120 * 1000;

async function check(feed) {
  try {
    const { items, url, via, filteredFrom, categoriesSeen } = await fetchItems(feed, { fresh: true, patient: true });
    const door = feed.fallback && url && !(feed.urls || []).includes(url) ? "api" : "rss";
    const newest = items[0]?.isoDate || items[0]?.pubDate || null;
    /* What a reader would actually get: the stories left after our own
       filters (wire copy, obituaries, sponsored posts...). A feed can answer
       with 30 items and still give readers nothing. */
    const kept = buildArticles(asSource(feed), items, { limit: 60 });
    const keptNewest = kept.map((a) => a.pubDate).sort().pop() || null;
    // Stories credited to a news agency: which readers get, and which not
    const wire = items.filter(creditedToAgency), stays = new Set(kept.map((a) => a.link));
    return {
      name: feed.name, ok: true, url, items: items.length, newest, door,
      kept: kept.length,
      keptDaysSinceNewest: keptNewest ? Math.floor((Date.now() - new Date(keptNewest)) / 86400000) : null,
      // "honest" means the first attempt was refused and the plain-named
      // retry got through: the Cloudflare question, answered per feed.
      via,
      ...(wire.length ? { agency: { kept: wire.filter((it) => stays.has(it.link)).map((it) => it.title), out: wire.filter((it) => !stays.has(it.link)).map((it) => it.title) } } : {}),
      // Answered, but the category filter kept nothing: what it did carry.
      ...(filteredFrom ? { filteredFrom, categoriesSeen } : {}),
      // A feed that still answers but stopped publishing months ago is its
      // own kind of broken, so say how stale it is.
      daysSinceNewest: newest ? Math.floor((Date.now() - new Date(newest)) / 86400000) : null,
    };
  } catch (err) {
    return { name: feed.name, ok: false, url: feed.api || (feed.urls || [])[0], error: err?.message || "failed" };
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const wantTowns = searchParams.get("towns") === "1";

  // Every distinct newsroom we depend on. ?towns=1 checks the ones tied to a
  // single municipality; the default checks the region-wide ones, which are
  // what most towns actually fall back to.
  // There are over a hundred and fifty feeds now, so they can be checked in
  // pages: ?towns=1&offset=40&limit=40. Without paging, everything at once.
  // ?scope=standing checks the Toronto, Ontario and Canada newsrooms every
  // reader gets (and reports whether a publisher answered by RSS or by its
  // WordPress API — see The Walrus).
  /* ?skip=blox leaves out Metroland and Torstar's papers. They turn
     Vercel away with "too many requests" when asked often, and every live
     check spends the allowance the collector needs; the archive's own
     record (feedWatch) says how they're doing instead. */
  const skipBlox = searchParams.get("skip") === "blox";
  const all = (searchParams.get("scope") === "standing"
    ? SOURCES
    : publisherFeeds(wantTowns ? "town" : "region"))
    .filter((f) => !skipBlox || lineOf(f) !== "blox");
  /* ?last=1 hands back the last full feed check, which is also saved. A
     check of thirty feeds with Metroland's papers among them takes a few
     minutes (they're asked one at a time), longer than some tools wait, so
     it can be started, left to finish, and read here afterwards. */
  if (searchParams.get("last") === "1") {
    const st = await getState();
    let last = null;
    try { last = JSON.parse(st.lastFeedCheck || "null"); } catch { last = null; }
    return Response.json(last || { ok: false, error: "No feed check saved yet." }, { headers: { "Cache-Control": "no-store" } });
  }

  /* ?sample=Be Giant shows what a newsroom's feed actually carries for its
     first stories: byline, categories, any credit line, the "Republished
     from" label we'd give each, and whether readers get it. &n=60 for more
     of them, &raw=1 for every field the feed sent, and up to eight newsrooms
     at once with a | between them. Read-only. */
  const wanted = (searchParams.get("sample") || "").toLowerCase().split("|").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  if (wanted.length) {
    const known = [...SOURCES, ...publisherFeeds()];
    const feeds = wanted.map((name) => known.find((f) => f.name.toLowerCase().includes(name)));
    if (!feeds.some(Boolean)) return Response.json({ ok: false, error: "No newsroom by that name." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const secret = process.env.CRON_SECRET;
    const trusted = secret && request.headers.get("authorization") === `Bearer ${secret}`;
    if (!trusted && !(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A feed check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    const plain = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const look = async (feed, i) => {
      if (!feed) return { asked: wanted[i], ok: false, error: "No newsroom by that name." };
      const { items, url } = await fetchItems(feed, { fresh: true, patient: true });
      const src = asSource(feed);
      const kept = new Set(buildArticles(src, items, { limit: 60 }).map((a) => a.link));
      return {
        name: feed.name, url, items: items.length,
        first: items.slice(0, Number(searchParams.get("n") || 6)).map((it) => {
          const text = plain(it.contentEncoded || it.content || it.description);
          return {
            title: it.title, link: it.link, date: it.isoDate || it.pubDate || null,
            creator: it.creator || null, author: it.author || null, categories: it.categories || [],
            republishedFrom: republishedFrom(src, it), kept: kept.has(it.link),
            credits: [...text.matchAll(/[^.]{0,80}\b(originally|republished|first (?:published|appeared)|courtesy of|be giant)\b[^.]{0,80}/gi)].map((m) => m[0].trim()).slice(0, 3),
            textEnd: text.slice(-200),
            ...(searchParams.get("raw") === "1" ? { raw: Object.fromEntries(Object.entries(it).map(([k, v]) => [k, (typeof v === "string" ? v : JSON.stringify(v) || "").slice(0, 160)])) } : {}),
          };
        }),
      };
    };
    const samples = await Promise.all(feeds.map((feed, i) => look(feed, i).catch((err) => ({ name: feed?.name, ok: false, error: err?.message || "failed" }))));
    return Response.json(samples.length === 1 ? samples[0] : { samples }, { headers: { "Cache-Control": "no-store" } });
  }

  /* ?ownname=Walrus,Napanee Beaver asks up to six newsrooms once, under our
     own name only: would one that turns away our first attempt, made as a
     browser, answer a feed reader that says who it is? Read-only. */
  const ownName = (searchParams.get("ownname") || "").toLowerCase().split(",").map((s) => s.trim()).filter((s) => s.length > 3).slice(0, 6);
  if (ownName.length) {
    if (!(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A feed check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    const all = [...SOURCES, ...publisherFeeds()];
    const asked = await Promise.all(ownName.map(async (q) => {
      const feed = all.find((f) => f.name.toLowerCase().includes(q));
      if (!feed) return { asked: q, error: "No newsroom by that name." };
      try {
        const { items, url, via } = await fetchItems({ ...feed, ownName: true }, { fresh: true });
        return { name: feed.name, answered: true, via, url, items: items.length, newest: items[0]?.isoDate || null, latest: items.slice(0, 3).map((it) => it.title) };
      } catch (err) {
        return { name: feed.name, answered: false, error: err?.message || "failed" };
      }
    }));
    return Response.json({ ownName: asked }, { headers: { "Cache-Control": "no-store" } });
  }

  /* ?doors=walrus,seaway shows what up to four newsrooms answer when asked
     under our own name (&browser=1: then as a browser too; &browser=first: in
     the other order), refusal page and all, and what their robots.txt says (door-check.js). Read-only. */
  const doors = (searchParams.get("doors") || "").toLowerCase().split(",").map((s) => s.trim()).filter((s) => s.length > 3).slice(0, 4);
  if (doors.length) {
    if (!(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A feed check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    const known = [...SOURCES, ...publisherFeeds()];
    const answers = await Promise.all(doors.map((q) => {
      const feed = known.find((f) => f.name.toLowerCase().includes(q));
      return feed ? checkDoors(feed, { browser: searchParams.get("browser") }) : { asked: q, error: "No newsroom by that name." };
    }));
    return Response.json({ doors: answers }, { headers: { "Cache-Control": "no-store" } });
  }

  /* ?shelves=1 goes through the archive itself rather than the feeds:
     per newsroom, what's stored, what no reader can ever see, what looks
     like junk the filters should catch, and towns collected for nobody
     lately (see audit.js). Asks no publisher, but reads the whole
     database, so it waits its turn like a feed check. */
  /* ?tidy=1 says what the daily tidy (tidy.js) would remove if it ran now.
     It removes nothing. */
  if (searchParams.get("tidy") === "1") {
    if (!(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    try {
      return Response.json({ dryRun: true, ...(await tidyArchive({ dryRun: true })) }, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return Response.json({ ok: false, error: err?.message || "check failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  }

  /* ?limits=1 lists what the daily limits keep off a page, by headline
     (limitsReport in audit.js): Toronto's, or &town=newmarket's. */
  if (searchParams.get("limits") === "1") {
    if (!(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    try {
      return Response.json(await limitsReport({ townSlug: searchParams.get("town") || undefined }), { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return Response.json({ ok: false, error: err?.message || "check failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  }

  /* ?towncheck=1 shows what the readers of 25 towns see on their own tab this
     week (town-check.js); &offset=25 for the next ones. Opens no town. */
  if (searchParams.get("towncheck") === "1") {
    if (!(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    const whole = (k, or) => Math.max(0, Math.floor(Number(searchParams.get(k) ?? or)) || 0);
    return Response.json(await checkTowns({ offset: whole("offset", 0), limit: Math.min(25, whole("limit", 25) || 25) }), { headers: { "Cache-Control": "no-store" } });
  }

  /* ?pictures=1 asks each picture server for its newest few, and says what
     it answers (picture-check.js): Toronto's page, or &town=newmarket's. */
  if (searchParams.get("pictures") === "1") {
    if (!(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    try {
      return Response.json(await checkPictures({ townSlug: searchParams.get("town") || undefined }), { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return Response.json({ ok: false, error: err?.message || "check failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  }

  if (searchParams.get("shelves") === "1") {
    const secret = process.env.CRON_SECRET;
    const trusted = secret && request.headers.get("authorization") === `Bearer ${secret}`;
    if (!trusted && !(await takeTurn("health", HEALTH_GAP_MS))) {
      return Response.json({ ok: false, error: "A check ran in the last two minutes. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } });
    }
    try {
      return Response.json(await auditArchive({ examples: Number(searchParams.get("examples") || 3) }), { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return Response.json({ ok: false, error: err?.message || "audit failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  }

  const offset = Number(searchParams.get("offset") || 0);
  const limit = Number(searchParams.get("limit") || all.length);
  const targets = all.slice(offset, offset + limit);

  // Asking every publisher is heavy, so without the secret it's one full
  // check every two minutes (see takeTurn). ?limit=0, the archive figures
  // alone, asks no one and is always open.
  const secret = process.env.CRON_SECRET;
  const trusted = secret && request.headers.get("authorization") === `Bearer ${secret}`;
  if (targets.length && !trusted && !(await takeTurn("health", HEALTH_GAP_MS))) {
    return Response.json(
      { ok: false, error: "A feed check ran in the last two minutes. Try again shortly, or use ?limit=0 for the archive figures alone." },
      { status: 429, headers: { "Retry-After": String(HEALTH_GAP_MS / 1000), "Cache-Control": "no-store" } },
    );
  }

  const started = Date.now();
  const results = new Array(targets.length);
  const lane = (indexes) => async () => {
    while (indexes.length) {
      const i = indexes.shift();
      results[i] = Date.now() - started > BUDGET_MS
        ? { name: targets[i].name, notChecked: true }
        : await check(targets[i]);
    }
  };
  const blox = [], wordpress = [], rest = [];
  targets.forEach((t, i) => ({ blox, wordpress }[lineOf(t)] || rest).push(i));
  await Promise.all([lane(blox)(), lane(wordpress)(), ...Array.from({ length: CONCURRENCY }, lane(rest))]);

  const notChecked = results.filter((r) => r.notChecked);
  const checked = results.filter((r) => !r.notChecked);
  const ok = checked.filter((r) => r.ok);
  const failed = checked.filter((r) => !r.ok);
  const stale = ok.filter((r) => r.daysSinceNewest !== null && r.daysSinceNewest > 30);
  // Answering with nothing to show is its own kind of broken.
  const empty = ok.filter((r) => r.items === 0);

  /* The archive's own report: how many towns are active, how many
     publications and stories are stored, the oldest story (which should
     settle at about 31 days), and what the collector did last time it ran.
     If lastCollectorRun is more than a day old, the schedules have stopped. */
  const archive = await archiveStats();

  const report = {
    finishedAt: new Date().toISOString(),
    checked: searchParams.get("scope") === "standing" ? "standing sources" : wantTowns ? "town feeds" : "region feeds",
    summary: `${ok.length} of ${checked.length} answering${failed.length ? `, ${failed.length} failing` : ""}${empty.length ? `, ${empty.length} empty` : ""}${stale.length ? `, ${stale.length} stale` : ""}${notChecked.length ? `, ${notChecked.length} not checked (out of time)` : ""}`,
    page: { offset, limit: targets.length, of: all.length, next: offset + targets.length < all.length ? offset + targets.length : null },
    neededHonestName: ok.filter((r) => r.via === "honest").map((r) => r.name),
    failing: failed,
    notChecked: notChecked.map((r) => r.name),
    empty: empty.map((r) => ({ name: r.name, url: r.url, filteredFrom: r.filteredFrom, categoriesSeen: r.categoriesSeen })),
    stale: stale.map((r) => ({ name: r.name, daysSinceNewest: r.daysSinceNewest })),
    answering: ok.map((r) => ({ name: r.name, items: r.items, kept: r.kept, daysSinceNewest: r.daysSinceNewest, keptDaysSinceNewest: r.keptDaysSinceNewest, via: r.via, ...(r.door === "api" ? { door: "api" } : {}), ...(r.agency ? { agency: r.agency } : {}) })),
    archive,
  };
  if (targets.length) await setState({ lastFeedCheck: { ...report, archive: undefined } }).catch(() => {});
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
