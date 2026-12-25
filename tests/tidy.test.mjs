/* What the daily tidy removes (app/lib/tidy.js), and above all what it must
   not. The parts that touch a database need REDIS_URL, as in CI; they use
   shelves named "test-tidy-…" and a town list of their own making. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "redis";
import { withinReach, tidyDeep, tidyUnread, UNREAD_KEEP_DAYS, MONTH_PRESSES, LEAVE_ALONE_DAYS } from "../app/lib/tidy.js";
import { archiveEnabled, bucketFor, ACTIVE_DAYS } from "../app/lib/archive.js";
import { resolveTown } from "../app/lib/towns.js";

const DAY = 86400000;
const now = Date.parse("2026-12-20T17:00:00Z");   // noon in Toronto
const at = (daysAgo, minute = 0) => now - daysAgo * DAY - minute * 60000;
const day = (n, daysAgo, o = {}) => Array.from({ length: n }, (_, i) => ({ link: `https://example.ca/news/${daysAgo}-${i}`, at: at(daysAgo, i), pubDate: new Date(at(daysAgo, i)).toISOString(), source: "Some Paper", title: `Story ${i}`, ...o }));
const deepest = 24 * (MONTH_PRESSES + 1);

test("a story counts as reachable up to the last press, in any one tab", () => {
  const list = day(deepest + 10, 10, { places: ["Toronto"], topics: [] });
  const reach = withinReach(list, now);
  assert.equal(reach.size, deepest);
  assert.ok(reach.has(list[deepest - 1].link) && !reach.has(list[deepest].link));
  // Deep in the full list, but at the top of its own town's tab
  const weekly = { ...list[0], link: "https://example.ca/weekly", places: ["Temiskaming Shores"] };
  assert.ok(withinReach([...list, weekly], now).has(weekly.link));
});

test("a story folded into a reachable card is reachable, and one past the month isn't", () => {
  const card = { link: "a", pubDate: new Date(at(3)).toISOString(), alsoLinks: [{ source: "B", link: "b" }], republishedLink: "c" };
  assert.deepEqual([...withinReach([card, { link: "old", pubDate: new Date(at(32)).toISOString() }], now)].sort(), ["a", "b", "c"]);
});

const skip = !process.env.REDIS_URL || !archiveEnabled() ? "no REDIS_URL" : false;
let r;
const keys = [];
let townsBefore = [];
async function shelf(bucket, rows, lastAdded) {
  keys.push(bucket);
  await r.hSet("archive:buckets", bucket, JSON.stringify({ name: bucket, lastAdded: new Date(lastAdded).toISOString() }));
  await r.zAdd(`z:${bucket}`, rows.map((s) => ({ score: s.at, value: s.link })));
  await r.hSet(`h:${bucket}`, Object.fromEntries(rows.map(({ link, at: _at, ...s }) => [link, JSON.stringify(s)])));
}
after(async () => {
  if (r) {
    for (const b of keys) { await r.del([`z:${b}`, `h:${b}`]); await r.hDel("archive:buckets", b); }
    await r.zRem("archive:active", ["leamington", "kenora"]);
    if (townsBefore.length) await r.zAdd("archive:active", townsBefore);
    await r.quit();
  }
  setTimeout(() => process.exit(process.exitCode || 0), 50).unref();
});

test("in the database: only what nobody would scroll to goes, and a dry run removes nothing", { skip }, async () => {
  r = await createClient({ url: process.env.REDIS_URL, RESP: 2 }).connect();
  const { buildFeed } = await import("../app/lib/feed.js");
  // A month of one very busy local newsroom, on a town no other test reads:
  // 14 stories a day for 30 days, 420 in its tab, more than 15 presses reach. Days 10 and 20 have ten
  // more, which the page's 15-a-day limit hides
  const slug = "leamington", presses = 15, reached = 24 * (presses + 1);
  const src = resolveTown(slug).feeds[0] || resolveTown(slug).regionFeeds[0];
  const bucket = bucketFor(src);
  const real = Date.now();
  const rows = [];
  for (let d = 0; d < 30; d++) for (let i = 0; i < 14; i++) {
    const t = real - d * DAY - (i + 1) * 60000;
    rows.push({ link: `https://example.test/news/${d}-${i}-tidy`, at: t, source: src.name, sourcePlace: "home", title: `Wabble${d}x${i} sprocket${d}y${i} holds`, pubDate: new Date(t).toISOString(), ...(d === 29 && i === 13 ? { undated: true } : {}) });
  }
  const extra = (d) => Array.from({ length: 10 }, (_, i) => {
    const t = real - d * DAY - (i + 15) * 60000;
    return { link: `https://example.test/news/${d}-extra${i}-tidy`, at: t, source: src.name, sourcePlace: "home", title: `Wobble${d}x${i} gadget${d}y${i} turns`, pubDate: new Date(t).toISOString() };
  });
  const [recent, older] = [extra(10), extra(20)];
  rows.push(...recent, ...older);
  await shelf(bucket, rows, real);
  const month = async () => (await buildFeed({ townSlug: slug, rangeKey: "month", archiveOnly: true })).body.articles.filter((a) => a.source === src.name).map((a) => a.link);
  const before = await month();
  const dry = await tidyDeep({ dryRun: true, towns: [slug], presses });
  assert.equal(await r.zCard(`z:${bucket}`), rows.length, "a dry run removed something");
  const going = dry.most.find((s) => s.name === bucket)?.stories;
  // The days straddle midnight, so the page's 15-a-day limit may hide a few
  assert.ok(going >= 30 && going <= rows.length - reached, `${going} would go`);
  await tidyDeep({ towns: [slug], presses });
  const left = new Set(await r.zRange(`z:${bucket}`, 0, -1));
  assert.equal(left.size, rows.length - going);
  assert.equal(await r.hLen(`h:${bucket}`), left.size);
  assert.ok(left.has(rows[419].link), "an undated story was removed");
  assert.ok(rows.filter((x) => x.at > real - LEAVE_ALONE_DAYS * DAY).every((x) => left.has(x.link)), "a story under two weeks old was removed");
  assert.ok(recent.some((x) => !before.includes(x.link)), "the page should hide some of day 10");
  assert.ok(older.some((x) => !left.has(x.link)), "what the page hides on day 20 should go");
  // What a reader can reach is exactly as it was
  assert.deepEqual((await month()).slice(0, reached), before.slice(0, reached));
});

test("in the database: shelves go a week after their towns leave collection, no sooner", { skip }, async () => {
  const towns = await r.zRangeWithScores("archive:active", 0, -1);
  townsBefore = towns.filter((t) => ["leamington", "kenora"].includes(t.value));
  const own = (slug) => bucketFor(resolveTown(slug).feeds[0] || resolveTown(slug).regionFeeds[0]);
  const graced = own("kenora");
  await r.zAdd("archive:active", [{ value: "kenora", score: now - (ACTIVE_DAYS + UNREAD_KEEP_DAYS - 1) * DAY }]);
  const old = now - 20 * DAY;
  const had = await r.hExists("archive:buckets", graced);
  if (!had) await shelf(graced, day(2, 25), old);
  await shelf("test-tidy-unread", day(3, 25), old);
  await shelf("test-tidy-justfiled", day(3, 2), now - DAY);
  const dry = await tidyUnread({ dryRun: true, now });
  assert.ok(dry.names.includes("test-tidy-unread"));
  assert.ok(!dry.names.includes("test-tidy-justfiled"), "a shelf filed on yesterday would go");
  assert.ok(!dry.names.includes(graced), "a town in its week of grace would lose its news");
  assert.equal(await r.zCard("z:test-tidy-unread"), 3);
  // Now for real, on this test's shelves alone
  if (dry.names.every((n) => n.startsWith("test-tidy-"))) {
    await tidyUnread({ now });
    assert.equal(await r.exists(["z:test-tidy-unread", "h:test-tidy-unread"]), 0);
    assert.ok(!(await r.hExists("archive:buckets", "test-tidy-unread")));
    assert.equal(await r.zCard("z:test-tidy-justfiled"), 3);
  }
  // The day after the week is up, it goes
  assert.ok((await tidyUnread({ dryRun: true, now: now + 2 * DAY })).newsrooms >= dry.newsrooms);
});
