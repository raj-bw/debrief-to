/* What the daily tidy removes (app/lib/tidy.js), and above all what it must
   not. The parts that touch a database need REDIS_URL, as in CI; they use
   shelves named "test-tidy-…" and a town list of their own making. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "redis";
import { pastLimits, tidyPastLimits, tidyUnread, newsroomNamed, UNREAD_KEEP_DAYS, SETTLED_DAYS } from "../app/lib/tidy.js";
import { archiveEnabled, bucketFor, ACTIVE_DAYS } from "../app/lib/archive.js";
import { resolveTown } from "../app/lib/towns.js";

const DAY = 86400000;
const now = Date.parse("2026-12-20T17:00:00Z");   // noon in Toronto
const at = (daysAgo, minute = 0) => now - daysAgo * DAY - minute * 60000;
const day = (n, daysAgo, o = {}) => Array.from({ length: n }, (_, i) => ({ link: `https://example.ca/news/${daysAgo}-${i}`, at: at(daysAgo, i), source: "Some Paper", title: `Story ${i}`, ...o }));
const paper = () => ({ name: "Some Paper" });

test("only a settled day's stories past the limit go, the oldest of that day", () => {
  assert.deepEqual(pastLimits(day(20, 10), 20, paper, now), []);
  assert.deepEqual(pastLimits(day(22, 10), 20, paper, now), ["https://example.ca/news/10-20", "https://example.ca/news/10-21"]);
  assert.deepEqual(pastLimits(day(50, SETTLED_DAYS), 20, paper, now), [], "a day still settling was touched");
  assert.equal(pastLimits(day(50, SETTLED_DAYS + 1), 20, paper, now).length, 30);
});

test("each newsroom and each day is counted on its own", () => {
  const two = [...day(8, 10), ...day(8, 10, { source: "Other Paper" }), ...day(8, 11)].map((s, i) => ({ ...s, link: `https://example.ca/${i}` }));
  assert.deepEqual(pastLimits(two, 8, (n) => ({ name: n }), now), []);
});

test("undated stories stay, and stories the filters hide are neither counted nor removed", () => {
  assert.deepEqual(pastLimits(day(30, 10, { undated: true }), 20, paper, now), []);
  const junk = day(10, 10).map((s) => ({ ...s, link: s.link.replace("/news/", "/video/"), at: s.at + 3600000 }));
  assert.deepEqual(pastLimits([...junk, ...day(20, 10)], 20, paper, now), []);
});

test("a newsroom is found by the name on its stories, with its own rules", () => {
  assert.equal(newsroomNamed("My Stratford Now").owner, "My Broadcasting Corporation");
  assert.equal(newsroomNamed("CBC Toronto").name, "CBC Toronto");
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

test("in the database: a dry run removes nothing, a real one only what it said", { skip }, async () => {
  r = await createClient({ url: process.env.REDIS_URL, RESP: 2 }).connect();
  await shelf("test-tidy-busy", day(26, 10), now);
  const dry = await tidyPastLimits({ dryRun: true, now });
  assert.equal(dry.most.find((s) => s.name === "test-tidy-busy").stories, 6);
  assert.equal(await r.zCard("z:test-tidy-busy"), 26);
  await tidyPastLimits({ now });
  assert.equal(await r.zCard("z:test-tidy-busy"), 20);
  assert.equal(await r.hLen("h:test-tidy-busy"), 20);
  assert.equal((await tidyPastLimits({ now })).most.find((s) => s.name === "test-tidy-busy"), undefined, "a second run found more");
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
