import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "redis";
import { archiveEnabled, bucketFor } from "../app/lib/archive.js";
import { resolveTown, pickerOptions } from "../app/lib/towns.js";
import { checkTowns, townsToCheck } from "../app/lib/town-check.js";

const skip = !process.env.REDIS_URL || !archiveEnabled() ? "no REDIS_URL" : false;
let r, bucket;
const standing = "https://www.cbc.ca/town-check/1";
after(async () => {
  if (r) { await r.zRem("z:shared", standing); await r.hDel("h:shared", standing); if (bucket) { await r.del([`z:${bucket}`, `h:${bucket}`]); await r.hDel("archive:buckets", bucket); } await r.quit(); }
  setTimeout(() => process.exit(process.exitCode || 0), 50).unref();
});

test("the town check covers every town once, neighbours together", () => {
  const all = townsToCheck();
  assert.equal(all.length, pickerOptions().length);
  assert.equal(new Set(all.map((t) => t.slug)).size, all.length);
  const seen = new Set();
  all.forEach((t, i) => { if (all[i - 1]?.region !== t.region) { assert.ok(!seen.has(t.region), t.region); seen.add(t.region); } });
});

test("a collected town is read from its shelf; Metroland isn't asked; no town joins collection", { skip }, async () => {
  r = await createClient({ url: process.env.REDIS_URL, RESP: 2 }).connect();
  const where = (slug) => townsToCheck().findIndex((t) => t.slug === slug);
  const slug = "kenora";                   // a town no other test reads
  const src = resolveTown(slug).feeds[0] || resolveTown(slug).regionFeeds[0];
  bucket = bucketFor(src);
  const rows = [1, 2, 3].map((d) => ({ link: `https://example.ca/kenora/${d}`, title: `Harbourfront plan, part ${"abc"[d - 1].repeat(5)}`, source: src.name, pubDate: new Date(Date.now() - d * 86400000).toISOString() }));
  await r.hSet("archive:buckets", bucket, JSON.stringify({ name: src.name, lastAdded: new Date().toISOString() }));
  await r.zAdd(`z:${bucket}`, rows.map((s) => ({ score: Date.parse(s.pubDate), value: s.link })));
  await r.hSet(`h:${bucket}`, Object.fromEntries(rows.map(({ link, ...s }) => [link, JSON.stringify(s)])));
  // An empty shared shelf would have the standing newsrooms asked
  const now = new Date();
  await r.zAdd("z:shared", [{ score: +now, value: standing }]);
  await r.hSet("h:shared", standing, JSON.stringify({ title: "Streetcar tracks renewed downtown", source: "CBC Toronto", sourcePlace: "Toronto", pubDate: now.toISOString() }));

  await r.zAdd("archive:active", { score: +now, value: slug });       // in collection, so read from its shelf alone
  const one = await checkTowns({ offset: where(slug), limit: 1 });
  assert.equal(one.towns[0].slug, slug);
  assert.deepEqual(one.towns[0].local.map((i) => one.stories[i].link).sort(), rows.map((s) => s.link));

  const ajax = await checkTowns({ offset: where("ajax"), limit: 1 });      // its own section and its region's, both Metroland's
  assert.deepEqual(ajax.towns[0].errors.map((e) => e.message), Array(2).fill("not asked (Metroland/Torstar)"));
  assert.deepEqual([one.towns[0].collected, ajax.towns[0].collected], [true, false]);
  assert.equal(await r.zScore("archive:active", slug), +now, "its place in the line is as it was");
  await r.zRem("archive:active", slug);
  assert.equal(await r.zScore("archive:active", "ajax"), null);
});

/* What a town's first reader gets, with made-up publishers: `ask` stands in
   for asking them. Its own paper's newest story is `own` days old. */
const firstVisit = async (slug, rangeKey, own, region) => {
  const { buildFeed } = await import("../app/lib/feed.js");
  const mine = new Set(resolveTown(slug).feeds.map((f) => f.name));
  const made = (src, daysAgo, n) => Array.from({ length: n }, (_, i) => ({ title: `${src.name} story ${"abcdefghij"[i].repeat(6)} ${daysAgo}`, link: `https://made-up.example/${encodeURIComponent(src.name)}/${daysAgo}/${i}`,
    source: src.name, sourcePlace: "home", description: "", topics: [], pubDate: new Date(Date.now() - daysAgo * 86400000 - i * 3600000).toISOString() }));
  const ask = async (src) => (mine.has(src.name) ? made(src, own, 9) : made(src, region, 3));
  const { body } = await buildFeed({ townSlug: slug, rangeKey, crawler: true, firstVisit: true, ask });
  return { town: body.town, home: body.articles.filter((a) => a.link.startsWith("https://made-up.example/")), mine };   // tests/seed.mjs has some of its own
};

test("on a first visit too, a paper with nothing this week gives way to its region's newsroom", { skip }, async () => {
  // Northern Bruce Peninsula's twice-monthly paper; Bayshore covers its region
  const quiet = await firstVisit("northern-bruce-peninsula", "week", 14, 1);
  assert.deepEqual([quiet.town.usingRegion, quiet.town.label], [true, resolveTown("northern-bruce-peninsula").regionName]);
  assert.ok(quiet.home.length > 0 && quiet.home.every((a) => !quiet.mine.has(a.source)));
  const busy = await firstVisit("northern-bruce-peninsula", "week", 2, 1);
  assert.deepEqual([busy.town.usingRegion, busy.home.every((a) => busy.mine.has(a.source))], [false, true]);
});

test("with nothing from the region either, the paper's last six stories stand in; a month already has them", { skip }, async () => {
  for (const [range, count] of [["today", 6], ["week", 6], ["month", 9]]) {
    const { town, home } = await firstVisit("minden-hills", range, 14, 14);
    assert.deepEqual([range, town.label, town.usingRegion, home.length], [range, "Minden Hills", false, count]);
    assert.ok(home.every((a) => a.places.includes("Minden Hills")), "they're on the town's tab");
  }
});
