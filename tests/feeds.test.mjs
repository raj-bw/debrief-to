/* Reading feeds, against a stand-in publisher on this machine: RSS with
   extra pages (`pages`), and the WordPress API with its own-domain rule. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fetchItems, fetcherForRun } from "../app/lib/fetch-feed.js";
import { newestDate, bucketFor } from "../app/lib/archive.js";
import { SOURCES } from "../app/lib/sources.js";
import { publisherFeeds, pickerOptions, resolveTown } from "../app/lib/towns.js";

let server, base, sharedHits = 0;
const rss = (n0, n1) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${
  Array.from({ length: n1 - n0 }, (_, i) => `<item><title>Story ${n0 + i}</title><link>https://paper.example/story-${n0 + i}/</link><pubDate>${new Date(Date.now() - (n0 + i) * 3600e3).toUTCString()}</pubDate></item>`).join("")
}</channel></rss>`;

before(async () => {
  server = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname === "/feed") {
      const page = Number(u.searchParams.get("paged") || 1);
      // Ten stories a page; page 2 repeats one from page 1; there is no page 3
      if (page === 1) return res.end(rss(0, 10));
      if (page === 2) return res.end(rss(9, 19));
      res.statusCode = 404; return res.end("not found");
    }
    if (u.pathname === "/shared") {
      sharedHits++;
      const item = (n, cat) => `<item><title>${cat} story ${n}</title><link>https://chain.example/${cat}-${n}/</link><category>${cat}</category><pubDate>${new Date().toUTCString()}</pubDate></item>`;
      return res.end(`<?xml version="1.0"?><rss version="2.0"><channel><title>Chain</title>${item(1, "Paris")}${item(2, "Cobourg")}${item(3, "Paris")}</channel></rss>`);
    }
    if (u.pathname === "/wp-json/wp/v2/posts") {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify([
        { link: `${base}/news/ours-1/`, title: { rendered: "Ours" }, date_gmt: "2026-10-01T12:00:00", excerpt: { rendered: "" } },
        { link: "https://sister-paper.example/news/theirs/", title: { rendered: "A sister paper's" }, date_gmt: "2026-10-01T12:00:00", excerpt: { rendered: "" } },
      ]));
    }
    res.statusCode = 404; res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("RSS: one page by default", async () => {
  const { items } = await fetchItems({ name: "Paper", urls: [`${base}/feed`] }, { fresh: true });
  assert.equal(items.length, 10);
});

test("RSS: `pages` reads further pages, skips repeats, and stops at the last page (background jobs)", async () => {
  const { items } = await fetchItems({ name: "Paper", urls: [`${base}/feed`], pages: 3 }, { fresh: true, patient: true });
  assert.equal(items.length, 19);
  assert.equal(new Set(items.map((i) => i.link)).size, 19);
});

test("RSS: a reader's first visit reads page one only", async () => {
  const { items } = await fetchItems({ name: "Paper", urls: [`${base}/feed`], pages: 3 }, { fresh: true });
  assert.equal(items.length, 10);
});

test("WordPress API: only stories on the paper's own site", async () => {
  const { items } = await fetchItems({ name: "Paper", kind: "wpjson", api: base, categoryId: 5, category: "news" }, { fresh: true });
  assert.deepEqual(items.map((i) => i.title), ["Ours"]);
});

test("newestDate ignores bad and far-future dates", () => {
  const day = 864e5;
  const newest = newestDate([
    { isoDate: new Date(Date.now() - 2 * day).toISOString() },
    { pubDate: new Date(Date.now() - day).toUTCString() },
    { isoDate: new Date(Date.now() + 9 * day).toISOString() },
    { isoDate: "not a date" },
  ]);
  assert.ok(Math.abs(Date.parse(newest) - (Date.now() - day)) < 2000);
  assert.equal(newestDate([]), null);
});

test("collector: papers sharing a feed each keep their own stories, from one request", async () => {
  const fetchOnce = fetcherForRun();
  const paris = { name: "Paris paper", urls: [`${base}/shared`], onlyCategories: ["Paris"] };
  const cobourg = { name: "Cobourg paper", urls: [`${base}/shared`], onlyCategories: ["Cobourg"] };
  const [a, b] = await Promise.all([fetchOnce(paris), fetchOnce(cobourg)]);
  assert.deepEqual(a.items.map((i) => i.title), ["Paris story 1", "Paris story 3"]);
  assert.deepEqual(b.items.map((i) => i.title), ["Cobourg story 2"]);
  assert.equal(sharedHits, 1);
});

test("excludeCategories drops a section, even when the feed writes & as &amp;", async () => {
  const { items } = await fetchItems({ name: "Chain", urls: [`${base}/shared`], excludeCategories: ["Paris"] }, { fresh: true });
  assert.deepEqual(items.map((i) => i.title), ["Cobourg story 2"]);
});

test("a newsroom marked ownName is asked once, as DebriefTO, never as a browser", async () => {
  // Turns away anything calling itself a browser, as The Walrus does
  const asked = [];
  const rss = `<rss version="2.0"><channel><title>x</title><item><title>A story</title><link>https://x.test/1</link></item></channel></rss>`;
  const server = createServer((req, res) => {
    const as = /Chrome/.test(req.headers["user-agent"]) ? "browser" : /^DebriefTO\//.test(req.headers["user-agent"]) ? "DebriefTO" : "?";
    asked.push(as);
    res.writeHead(as === "browser" ? 403 : 200, { "Content-Type": "application/rss+xml" }).end(as === "browser" ? "" : rss);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const urls = [`http://127.0.0.1:${server.address().port}/feed`];
  try {
    const own = await fetchItems({ name: "Own", urls, ownName: true }, { fresh: true });
    assert.deepEqual([own.items.length, own.via, asked], [1, "honest", ["DebriefTO"]]);
    asked.length = 0;
    const other = await fetchItems({ name: "Other", urls }, { fresh: true });
    assert.deepEqual([other.items.length, other.via, asked], [1, "honest", ["browser", "DebriefTO"]]);
  } finally { server.close(); }
});

test("a Metroland town is its own section, never the region's news under the town's name", () => {
  const sections = pickerOptions().map((o) => resolveTown(o.slug)).filter((t) => t.tier === "town")
    .flatMap((t) => t.feeds.filter((f) => f.kind === "metroland" && !f.sections).map((f) => [t, f])).filter(([, f]) => /ontario-communities/.test(decodeURIComponent(f.urls.join(" "))));
  assert.equal(sections.length, 40);
  for (const [t, f] of sections) {
    assert.equal(f.urls.length, 1, t.townName);
    for (const r of t.regionFeeds) assert.notEqual(bucketFor(f), bucketFor(r), `${t.townName} shares its region's shelf`);
    // Not the shelf that has the region's stories filed as the town's
    assert.notEqual(bucketFor(f), bucketFor({ urls: [f.urls[0].replace("l=60", "l=30")] }), t.townName);
  }
});

test("Seaway News is read by the feed its rules allow, onto the shelf it had", () => {
  const seaway = publisherFeeds().filter((f) => f.name.includes("(Seaway News)"));
  assert.ok(seaway.length > 0);
  for (const f of seaway) {
    assert.ok(!f.api && f.urls.every((u) => !u.includes("/wp-json/")), "its robots.txt disallows /wp-json/");
    assert.equal(bucketFor(f), bucketFor({ kind: "wpjson", api: "https://www.cornwallseawaynews.com", categoryId: 19 }), "a month of stories would be orphaned");
  }
});

test("The Walrus, which turns our address away, is the only one asked once a day", () => {
  assert.deepEqual([...SOURCES, ...publisherFeeds()].filter((f) => f.onceADay).map((f) => f.name), ["The Walrus"]);
});

test("the newsrooms that refuse the browser's name every hour carry ownName", () => {
  const marked = new Set([...SOURCES, ...publisherFeeds()].filter((f) => f.ownName).map((f) => f.name.match(/\(([^)]*)\)$/)?.[1] ?? f.name));
  assert.deepEqual([...marked].sort(), ["Bruce Peninsula Press", "Kingstonist", "The Napanee Beaver", "The Review", "The Walrus"]);
});

test("Dufferin's townships have a newsroom that answers, beside the Citizen whose feed is gone", () => {
  for (const slug of ["amaranth", "east-garafraxa", "grand-valley", "melancthon", "mono", "mulmur"]) {
    const t = resolveTown(slug);
    assert.equal(t.label, "Dufferin County", slug);
    assert.ok(t.feeds.some((f) => f.name === "Shelburne Free Press"), slug);
  }
  assert.equal(resolveTown("shelburne").feeds[0].name, "Shelburne Free Press");
});
