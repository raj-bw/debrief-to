import { fetcherForRun, lineOf } from "../../lib/fetch-feed";
import { buildArticles } from "../../lib/articles";
import { originalsIndex, markCopies } from "../../lib/cluster";
import { buildJobs } from "../../lib/collect-jobs";
import { tidyArchive } from "../../lib/tidy";
import {
  archiveEnabled, archiveBackend, storeArticles,
  trimAll, makeRoom, getState, setState, torontoDay, RETENTION_DAYS,
  newestDate, recordFeedAnswers, shelfNewest, readArticles, removeStories, takeTurn,
} from "../../lib/archive";

/* ---- The collector ----
   Visits every publication the site depends on and stores what's new, so
   the archive keeps filling whether or not anyone is reading. This is what
   makes the site self-sufficient: readers only ever read.

   Who calls it:
     - Vercel Cron, once a day (the most the free plan allows). The floor:
       it runs as long as the project exists.
     - A GitHub Action, every hour. Readers read only from the archive, so
       this is how fresh the site is: a story appears within the hour.
   Either alone keeps the archive whole; together they cover for each other.

   What it collects: the standing sources, plus every publication — own and
   regional — of every town anyone has ever picked. Newmarket always.

   Once a Toronto day it also applies the 31-day rule to every shelf, and
   tidies away what no reader would reach (app/lib/tidy.js).

   Protection: if CRON_SECRET is set in Vercel, callers must send it (Vercel
   Cron does so automatically; the GitHub Action reads it from a repository
   secret). If it isn't set, the route still works but will only run once
   every twenty minutes, so it can't be used to hammer publishers. ---- */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUDGET_MS = 240 * 1000;         // stop starting new work after four minutes
const CONCURRENCY = 6;
const MIN_GAP_WITHOUT_SECRET_MS = 20 * 60 * 1000;
// A newsroom asked once a day (`onceADay`, see The Walrus in sources.js): just
// under a day, so it falls to the same hourly run each time
const ONCE_A_DAY_MS = 23.5 * 60 * 60 * 1000;


async function collectOne(job, fetchOnce, originals) {
  try {
    const got = await fetchOnce(job.src);
    const agencyCopies = [];
    const articles = buildArticles(job.src, got.items, { limit: 60, agencyCopies });
    // Any of those filed before the rule for them (or before the byline said so)
    if (agencyCopies.length) await removeStories(job.bucket, agencyCopies).catch(() => null);
    // A copy of a standing newsroom's story, in a town paper or in another
    // standing newsroom: TorontoToday carries Be Giant's (see markCopies)
    markCopies(articles, await originals);
    const { added } = await storeArticles(job.bucket, job.src.name, articles);
    // A paper sharing a feed may have none of its stories in this run; its
    // newest is then the newest already on its shelf.
    const shared = Boolean(job.src.onlyCategories?.length);
    const newest = newestDate(got.items) ?? (shared ? await shelfNewest(job.bucket).catch(() => null) : null);
    return { name: job.src.name, ok: true, items: articles.length, added, via: got.via, newest, shared };
  } catch (err) {
    return { name: job.src.name, ok: false, error: String(err?.message || err).slice(0, 120) };
  }
}

export async function GET(request) {
  const started = Date.now();
  if (!archiveEnabled()) {
    return Response.json({ ok: false, error: "No archive configured.", backend: archiveBackend() }, { status: 503 });
  }

  const secret = process.env.CRON_SECRET;
  const state = await getState();
  if (secret) {
    if (request.headers.get("authorization") !== `Bearer ${secret}`) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  } else {
    let last = 0;
    try { last = Date.parse(JSON.parse(state.lastRun || "{}").finishedAt || 0) || 0; } catch { last = 0; }
    if (Date.now() - last < MIN_GAP_WITHOUT_SECRET_MS) {
      return Response.json({ ok: true, skipped: "ran less than 20 minutes ago (set CRON_SECRET to lift this)" });
    }
  }

  // Room first, so a full database never makes the run's writes fail.
  const room = await makeRoom().catch(() => null);

  // ?part=1&of=2: this run's share of the publications (see partOf)
  const url = new URL(request.url);
  // Without CRON_SECRET only one run per 20 minutes is allowed, so part 2
  // would always be turned away: there, a run is always everything.
  const of = secret ? Number(url.searchParams.get("of")) || 1 : 1;
  const part = Number(url.searchParams.get("part")) || 1;
  const { jobs: all, towns } = await buildJobs({ part, of });
  const jobs = [];
  for (const j of all) if (!j.src.onceADay || (await takeTurn(`daily:${j.src.name}`, ONCE_A_DAY_MS))) jobs.push(j);
  const results = [];
  const notReached = [];
  const fetchOnce = fetcherForRun();
  // The standing newsrooms' last month, once per run, to recognise copies by
  const originals = readArticles(["shared"], Date.now() - RETENTION_DAYS * 86400000, 6000)
    .then((r) => originalsIndex(r.articles)).catch(() => null);

  // Most publishers: a few at a time.
  const queue = jobs.filter((j) => !lineOf(j.src));
  const worker = async () => {
    while (queue.length) {
      if (Date.now() - started > BUDGET_MS) { notReached.push(...queue.splice(0)); return; }
      results.push(await collectOne(queue.shift(), fetchOnce, originals));
    }
  };
  // Metroland/Torstar's papers, and the papers read through a WordPress API
  // (Postmedia's), each run in a lane of their own, in parallel with
  // everything else: fetch-feed spaces their requests out and waits out any
  // 429, and they never hold up publishers that don't need to wait.
  const lane = (name) => (async () => {
    for (const j of jobs.filter((x) => lineOf(x.src) === name)) {
      if (Date.now() - started > BUDGET_MS) { notReached.push(j); continue; }
      results.push(await collectOne(j, fetchOnce, originals));
    }
  })();
  await Promise.all([...Array.from({ length: CONCURRENCY }, worker), lane("blox"), lane("wordpress")]);

  // The 31-day rule, once a day.
  let trimmed = null;
  const today = torontoDay();
  if (state.lastTrimDay !== today) {
    try {
      trimmed = await trimAll();
      await setState({ lastTrimDay: today, retentionInForce: String(room?.retentionDays ?? RETENTION_DAYS) });
    }
    catch (err) { trimmed = { error: err?.message }; }
    // Then the shelves nobody reads and the stories no reader would reach
    // (it reads every active town's month: some seconds, so only with time left)
    let tidied;
    if (Date.now() - started > BUDGET_MS - 20000) tidied = { skipped: "no time left in this run; tomorrow's will" };
    else try { tidied = await tidyArchive(); } catch (err) { tidied = { error: err?.message }; }
    trimmed = { ...trimmed, tidied };
    await setState({ lastTidy: { at: new Date().toISOString(), ...tidied } }).catch(() => {});
  }

  const failed = results.filter((r) => !r.ok);
  const summary = {
    finishedAt: new Date().toISOString(),
    ...(of > 1 ? { part: `${part} of ${of}` } : {}),
    seconds: Math.round((Date.now() - started) / 1000),
    towns,
    publications: jobs.length,
    answered: results.length - failed.length,
    failed: failed.length,
    storiesAdded: results.reduce((n, r) => n + (r.added || 0), 0),
    notReached: notReached.length,
    memory: room?.memory || null,
    retentionDays: room?.retentionDays ?? null,
  };
  await setState({ lastRun: summary }).catch(() => {});

  // Each newsroom's answer, for the nightly report (see feedWatch). A paper
  // filed on several shelves counts as answering if any of them got through.
  const answers = new Map();
  for (const r of results) {
    if (!answers.has(r.name) || (r.ok && !answers.get(r.name).ok)) {
      answers.set(r.name, r.ok
        ? { name: r.name, ok: true, newest: r.newest, items: r.items, shared: r.shared }
        : { name: r.name, ok: false, error: r.error });
    }
  }
  await recordFeedAnswers([...answers.values()]).catch(() => {});

  return Response.json({
    ok: true,
    ...summary,
    trimmed,
    failures: failed.map((r) => `${r.name}: ${r.error}`),
    neededHonestName: results.filter((r) => r.via === "honest").map((r) => r.name),
  }, { headers: { "Cache-Control": "no-store" } });
}
