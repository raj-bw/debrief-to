import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "redis";
import { withinDailyLimit, withinCrimeLimit, BLOTTER_PER_DAY, PER_SOURCE_PER_DAY, PER_SOURCE_PER_DAY_IN_TAB, TORONTO_PER_DAY, HOME_PER_DAY, tabLimit } from "../app/lib/feed-caps.js";
import { clusterStories } from "../app/lib/cluster.js";
import { archiveEnabled, bucketFor } from "../app/lib/archive.js";
import { resolveTown } from "../app/lib/towns.js";

// Newest first, as the feed has them: hour 23 down
const card = (source, hour, extra = {}) => ({
  title: `${source} ${hour}`, source, sourcePlace: "Canada", link: `https://${source}.example/${extra.day || 10}/${hour}`,
  pubDate: `2026-12-${extra.day || 10}T${String(hour).padStart(2, "0")}:00:00Z`, ...extra,
});
const links = (list) => list.map((a) => a.link);

test("a newsroom's own stories stop at its daily limit, newest kept", () => {
  const day = [22, 21, 20, 19, 18, 17, 16].map((h) => card("star", h));
  assert.deepEqual(links(withinDailyLimit(day)), links(day.slice(0, PER_SOURCE_PER_DAY)));
  // A Toronto newsroom has more room, the reader's own more again, and each
  // day starts over
  const toronto = Array.from({ length: 12 }, (_, i) => card("star", 22 - i, { sourcePlace: "Toronto" }));
  assert.deepEqual(links(withinDailyLimit(toronto)), links(toronto.slice(0, TORONTO_PER_DAY)));
  const home = Array.from({ length: 18 }, (_, i) => card("local", 22 - i, { sourcePlace: "home" }));
  assert.equal(withinDailyLimit(home).length, HOME_PER_DAY);
  assert.equal(withinDailyLimit([...day, ...day.map((a, i) => card("star", 22 - i, { day: 11 }))]).length, PER_SOURCE_PER_DAY * 2);
});

test("a story several newsrooms carried stays past the limit, and none of the newsroom's own makes way", () => {
  const own = [22, 21, 20, 19, 18].map((h) => card("star", h));
  const shared = card("star", 12, { alsoCoveredBy: ["cbc"], alsoLinks: [{ source: "cbc", link: "https://cbc.example/1" }] });
  const late = card("star", 11);
  const kept = links(withinDailyLimit([...own, shared, late]));
  assert.deepEqual(kept, links([...own, shared]));
  // Within the limit it takes a place, as before: the newsroom's own sixth card still goes
  const early = { ...shared, pubDate: "2026-12-10T23:30:00Z" };
  assert.deepEqual(links(withinDailyLimit([early, ...own])), links([early, ...own.slice(0, 4)]));
});

test("a republished story stays when its original is folded into its card, not otherwise", () => {
  const own = [22, 21, 20, 19, 18].map((h) => card("today", h));
  const copy = card("today", 15, { republishedFrom: "Be Giant", republishedLink: "https://begiant.example/1" });
  assert.ok(links(withinDailyLimit([...own, copy], new Map([[copy.republishedLink, {}]]))).includes(copy.link));
  assert.ok(!links(withinDailyLimit([...own, copy], new Map())).includes(copy.link));
  assert.ok(!links(withinDailyLimit([...own, card("today", 14, { republishedFrom: "Welland Tribune" })])).includes("https://today.example/10/14"));
});

test("folded and then limited: a busy day at one newsroom no longer hides another's copy", () => {
  const headline = "Northlander set to run from Toronto to northern Ontario for first time in 14 years";
  const busy = ["Ferry docks reopen", "Library hours grow", "School board votes tonight", "Rink opens downtown", "Museum adds a wing", "Bakery turns fifty", "Bridge gets repainted", "Orchestra names conductor"]
    .map((title, i) => card("CBC Toronto", 22 - i, { title, description: title, sourcePlace: "Toronto" }));
  const pair = [card("CBC Toronto", 12, { title: headline, sourcePlace: "Toronto" }), card("The Trillium", 11, { title: headline, sourcePlace: "Ontario" })];
  const out = withinDailyLimit(clusterStories([...busy, ...pair]));
  const it = out.find((a) => a.title === headline);
  assert.deepEqual(it?.alsoCoveredBy, ["The Trillium"]);
  assert.equal(busy.length, TORONTO_PER_DAY);
  assert.equal(out.length, TORONTO_PER_DAY + 1);
});

test("crime items: a town's own don't compete with the city's, and a shared one stays", () => {
  const isCrime = (a) => /charged/.test(a.title);
  const crime = (source, hour, extra) => card(source, hour, { title: `${source} ${hour} charged`, ...extra });
  const home = { sourcePlace: "home" };
  const others = [22, 21, 20, 19].map((h) => crime("star", h));
  const own = [15, 14, 13].map((h) => crime("local", h, home));
  const shared = crime("local", 9, { ...home, alsoLinks: [{ source: "star", link: "https://star.example/1" }] });
  const plain = card("star", 8);
  const kept = links(withinCrimeLimit([...others, ...own, shared, plain], isCrime));
  assert.deepEqual(kept, links([...others.slice(0, BLOTTER_PER_DAY), ...own.slice(0, BLOTTER_PER_DAY), shared, plain]));
  // Each day starts over
  assert.equal(withinCrimeLimit([crime("star", 9, { day: 11 }), ...others], isCrime).length, 1 + BLOTTER_PER_DAY);
});

const skip = !process.env.REDIS_URL || !archiveEnabled() ? "no REDIS_URL" : false;
let r, bucket;
const maple = [];                           // stories put on the shared shelf below
after(async () => {
  if (maple.length) { await r.zRem("z:shared", maple); await r.hDel("h:shared", maple); }
  if (r) { if (bucket) { await r.del([`z:${bucket}`, `h:${bucket}`]); await r.hDel("archive:buckets", bucket); } await r.quit(); }
  setTimeout(() => process.exit(process.exitCode || 0), 50).unref();
});

test("a busy Canada newsroom's sixth to tenth stories of a day are sent for its own tab, apart from the rest", { skip }, async () => {
  assert.deepEqual(["Canada", "Ontario", "Toronto", "home"].map(tabLimit), [10, 10, TORONTO_PER_DAY, HOME_PER_DAY]);
  r ||= await createClient({ url: process.env.REDIS_URL, RESP: 2 }).connect();
  const { buildFeed } = await import("../app/lib/feed.js");
  const { limitsReport } = await import("../app/lib/audit.js");
  const { withinReach } = await import("../app/lib/tidy.js");
  const slug = "hearst";                    // nowhere near the other test's town, whose shelves would be remembered
  // Twelve in one afternoon, five days ago: tests/seed.mjs, when it ran first,
  // has a Maple story in each of the last three days
  const start = new Date(Date.now() - 5 * 86400000); start.setUTCHours(16, 0, 0, 0);
  const rows = Array.from({ length: 12 }, (_, i) => ({ link: `https://readthemaple.example/tab/${i}`, source: "The Maple", sourcePlace: "Canada",
    title: `Pension item number ${i}: ${"abcdefghijkl"[i].repeat(7)}`, description: "", pubDate: new Date(+start + i * 1200000).toISOString() }));
  maple.push(...rows.map((a) => a.link));
  await r.zAdd("z:shared", rows.map((s) => ({ score: Date.parse(s.pubDate), value: s.link })));
  await r.hSet("h:shared", Object.fromEntries(rows.map(({ link, ...s }) => [link, JSON.stringify(s)])));

  const { body, leftOut } = await buildFeed({ townSlug: slug, rangeKey: "week", archiveOnly: true });
  const mine = (list) => list.filter((a) => maple.includes(a.link)).map((a) => Number(a.link.split("/").pop())).sort((a, b) => b - a);
  assert.deepEqual(mine(body.articles), [11, 10, 9, 8, 7], "the page everyone gets keeps its limit");
  assert.equal(mine(body.articles).length, PER_SOURCE_PER_DAY);
  assert.deepEqual(mine(body.tabOnly), [6, 5, 4, 3, 2]);
  assert.equal(PER_SOURCE_PER_DAY + mine(body.tabOnly).length, PER_SOURCE_PER_DAY_IN_TAB);
  assert.deepEqual(mine(leftOut.dailyLimit), [1, 0], "past ten, nobody sees it");
  assert.ok(body.tabOnly.every((a) => a.sourcePlace === "Canada" || a.sourcePlace === "Ontario"));

  // The report tells the three apart, and the tidy keeps what the tab shows
  const line = (await limitsReport({ townSlug: slug })).newsrooms.find((n) => n.name === "The Maple");
  assert.deepEqual([line.dailyLimit, line.inItsTab], [5, 10]);
  assert.ok(line.onlyInItsTab >= 5 && line.hidden >= 2, JSON.stringify(line));   // other checks' stories may add to these
  const reach = withinReach(body.articles, Date.now(), 20, body.tabOnly);
  assert.ok(body.tabOnly.every((a) => reach.has(a.link)));
  assert.ok(!reach.has(maple[0]));
});

test("the report names each story the limits hid, and what's on the page stays out of it", { skip }, async () => {
  r ||= await createClient({ url: process.env.REDIS_URL, RESP: 2 }).connect();
  const { limitsReport } = await import("../app/lib/audit.js");
  const slug = "dryden";                    // a town no other test reads
  const src = resolveTown(slug).feeds[0] || resolveTown(slug).regionFeeds[0];
  bucket = bucketFor(src);
  // Three days ago: 18 stories, one every half hour from 8:00 am Toronto time.
  // Their own limit is 15, so the first three, all before 9:30, are hidden
  const start = new Date(Date.now() - 3 * 86400000); start.setUTCHours(13, 0, 0, 0);
  const rows = Array.from({ length: 18 }, (_, i) => ({ link: `https://example.ca/limits/${i}`, title: `Council item number ${i}: ${"abcdefghijklmnopqr"[i].repeat(6)}`, source: src.name, pubDate: new Date(+start + i * 1800000).toISOString() }));
  await r.hSet("archive:buckets", bucket, JSON.stringify({ name: src.name, lastAdded: new Date().toISOString() }));
  await r.zAdd(`z:${bucket}`, rows.map((s) => ({ score: Date.parse(s.pubDate), value: s.link })));
  await r.hSet(`h:${bucket}`, Object.fromEntries(rows.map(({ link, ...s }) => [link, JSON.stringify(s)])));

  const report = await limitsReport({ townSlug: slug });
  const mine = report.hiddenByDailyLimit.filter((a) => a.source === src.name);
  assert.deepEqual(mine.map((a) => a.link).sort(), rows.slice(0, 3).map((a) => a.link));
  const line = report.newsrooms.find((n) => n.name === src.name);
  assert.equal(line.dailyLimit, HOME_PER_DAY);
  assert.deepEqual([line.shown, line.hidden], [HOME_PER_DAY, 3]);
  assert.ok(line.hiddenMorning >= 1 && mine.find((a) => a.link.endsWith("/0")).morning);
  assert.equal(await r.zScore("archive:active", slug), null);      // reading it opens no town
});
