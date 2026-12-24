import test from "node:test";
import assert from "node:assert/strict";
import { withinDailyLimit, PER_SOURCE_PER_DAY, HOME_PER_DAY } from "../app/lib/feed-caps.js";
import { clusterStories } from "../app/lib/cluster.js";

// Newest first, as the feed has them: hour 23 down
const card = (source, hour, extra = {}) => ({
  title: `${source} ${hour}`, source, sourcePlace: "Toronto", link: `https://${source}.example/${extra.day || 10}/${hour}`,
  pubDate: `2026-12-${extra.day || 10}T${String(hour).padStart(2, "0")}:00:00Z`, ...extra,
});
const links = (list) => list.map((a) => a.link);

test("a newsroom's own stories stop at its daily limit, newest kept", () => {
  const day = [22, 21, 20, 19, 18, 17, 16].map((h) => card("star", h));
  assert.deepEqual(links(withinDailyLimit(day)), links(day.slice(0, PER_SOURCE_PER_DAY)));
  // The reader's own newsroom has more room, and each day starts again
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
  const busy = ["Ferry docks reopen", "Library hours grow", "School board votes tonight", "Rink opens downtown", "Museum adds a wing"]
    .map((title, i) => card("CBC Toronto", 22 - i, { title, description: title }));
  const pair = [card("CBC Toronto", 12, { title: headline }), card("The Trillium", 11, { title: headline, sourcePlace: "Ontario" })];
  const out = withinDailyLimit(clusterStories([...busy, ...pair]));
  const it = out.find((a) => a.title === headline);
  assert.deepEqual(it?.alsoCoveredBy, ["The Trillium"]);
  assert.equal(out.length, 6);
});
