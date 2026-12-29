/* The newsroom list is hand-edited data, and a slip in it fails quietly: a
   misspelled town just never gets its paper, a removed source leaves its
   About-page entry behind. These checks catch that before it goes live. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PUBLISHERS } from "../app/lib/publishers.js";
import { SOURCES } from "../app/lib/sources.js";
import { NEWSROOM_REGION, HOMEPAGE_OVERRIDE, REGION_ORDER } from "../app/lib/regions.js";
import { PICKS } from "../app/lib/picks.js";
import { isPaywalled } from "../app/lib/filters.js";
import { KNOWN } from "../app/lib/communities.js";
import { councilPortal } from "../app/lib/councils.js";
import { UNMATCHED_SERVES, townOptions, pickerOptions, searchTowns, homeTab, resolveTown, publisherFeeds, localNewsrooms, PLACE_COUNT } from "../app/lib/towns.js";

const isHttps = (u) => { try { return new URL(u).protocol === "https:"; } catch { return false; } };
const WAYS_IN = ["urls", "wp", "village", "blox"];

test("every publisher has a name and exactly one way in", () => {
  for (const p of PUBLISHERS) {
    assert.ok(p.name && typeof p.name === "string", `a publisher without a name: ${JSON.stringify(p).slice(0, 80)}`);
    const ways = WAYS_IN.filter((k) => p[k]);
    assert.equal(ways.length, 1, `${p.name} has ${ways.length ? ways.join(" and ") : "no"} way in (one of ${WAYS_IN.join(", ")})`);
  }
});

test("publisher and source names are unique", () => {
  const names = [...PUBLISHERS, ...SOURCES].map((p) => p.name);
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  assert.deepEqual(dupes, [], `listed twice: ${dupes.join(", ")}`);
});

test("feed addresses are https", () => {
  for (const p of [...PUBLISHERS, ...SOURCES]) {
    for (const u of p.urls || []) assert.ok(isHttps(u), `${p.name}: ${u}`);
    if (p.wp) assert.ok(isHttps(p.wp.api), `${p.name}: ${p.wp.api}`);
    if (p.fallback?.api) assert.ok(isHttps(p.fallback.api), `${p.name} fallback: ${p.fallback.api}`);
  }
});

test("WordPress API entries name a category id and its slug", () => {
  for (const p of PUBLISHERS.filter((x) => x.wp)) {
    assert.ok(Number.isInteger(p.wp.categoryId) && p.wp.categoryId > 0, `${p.name}: categoryId`);
    assert.match(p.wp.category || "", /^[a-z0-9-]+$/, `${p.name}: category slug`);
  }
});

test("`pages` is only on plain RSS, between 2 and 5", () => {
  for (const p of PUBLISHERS.filter((x) => "pages" in x)) {
    assert.ok(p.urls, `${p.name}: pages only works with urls`);
    assert.ok(Number.isInteger(p.pages) && p.pages >= 2 && p.pages <= 5, `${p.name}: pages = ${p.pages}`);
  }
});

test("every town a publisher serves is a real Ontario municipality", () => {
  assert.deepEqual(UNMATCHED_SERVES, [], `not matched to a municipality: ${UNMATCHED_SERVES.join("; ")}`);
  for (const p of PUBLISHERS.filter((x) => x.home)) {
    assert.ok((p.serves || []).includes(p.home), `${p.name}: home "${p.home}" is not in its serves list`);
  }
});

test("every municipality gets at least one newsroom", () => {
  const towns = townOptions();
  // All but Toronto, which has its own tab rather than being a hometown
  assert.equal(towns.length, PLACE_COUNT - 1);
  assert.ok(!towns.some((t) => t.slug === "toronto"));
  const bare = towns.filter((t) => { const r = resolveTown(t.slug); return !(r.feeds?.length || r.regionFeeds?.length); });
  assert.deepEqual(bare.map((t) => t.name), []);
});

test("Toronto is in the picker once, and selects the Toronto tab", () => {
  const options = pickerOptions();
  assert.equal(options.length, PLACE_COUNT, "every municipality, Toronto included");
  const toronto = options.filter((t) => t.slug === "toronto");
  assert.equal(toronto.length, 1);
  assert.match(toronto[0].sourceName, /CBC Toronto/);
  // Picking it, or arriving with an old borough's name, gives the Toronto tab,
  // never a second Toronto chip
  for (const slug of ["toronto", "scarborough", "north-york"]) {
    const town = resolveTown(slug);
    assert.equal(town.label, null, slug);
    assert.equal(homeTab(town), "Toronto", slug);
  }
  // Every other town's tab is its own label, or none
  for (const t of townOptions()) assert.equal(homeTab(resolveTown(t.slug)), resolveTown(t.slug).label, t.slug);
});

/* Typing in the town picker. It used to list every town whose region had the
   word in it, alphabetically: "Ottawa" was fourteenth, under towns in the
   Upper Ottawa Valley. */
const options = pickerOptions();
const search = (q) => searchTowns(options, q, KNOWN);
const rows = (q) => search(q).towns.map((t) => t.name + (t.via ? ` (${t.via})` : ""));
// As someone might type it on a phone: no accents, periods, hyphens or capitals
const plain = (name) => name.normalize("NFD").replace(/[\u0300-\u036f.'\u2019]/g, "").replace(/[^A-Za-z0-9]+/g, " ").toLowerCase();
const placeOf = (listed) => listed.replace(/^(?:part of|near) /, "");

test("typing a town's name puts that town first", () => {
  const found = (q) => search(q).towns.map((t) => t.name);
  for (const t of options) {
    for (const q of [t.name, ` ${t.name.toUpperCase()} `, plain(t.name)]) assert.equal(found(q)[0], t.name, q);
    assert.ok(found(t.name.slice(0, 4)).includes(t.name), `${t.name} by its first letters`);
  }
  for (const q of ["Ottawa", "Windsor", "Peterborough", "London", "Toronto"]) assert.deepEqual(rows(q), [q]);
  // The name itself, then names that start with it, then the rest; then towns near it, and a hamlet
  assert.deepEqual(rows("perth"), ["Perth", "Perth East", "Perth South", "North Perth", "West Perth",
    "Drummond/North Elmsley (near Perth)", "Tay Valley (near Perth)", "South Frontenac (Perth Road Village)"]);
  for (const [q, name] of [["st catharines", "St. Catharines"], ["Sault St Marie", "Sault Ste. Marie"], ["niagara on the lake", "Niagara-on-the-Lake"], ["stouffville", "Whitchurch-Stouffville"]]) assert.deepEqual(found(q), [name], q);
  assert.deepEqual(found(""), options.map((t) => t.name), "nothing typed lists every town");
  assert.deepEqual(found("zzzz"), []);
});

test("both Hamiltons are in the list, the city first", () => {
  assert.deepEqual(rows("Hamilton"), ["Hamilton", "Hamilton Township"]);
  assert.deepEqual(rows("Bewdley"), ["Hamilton Township (Bewdley)"]);
  const township = resolveTown("hamilton-township"), city = resolveTown("hamilton");
  assert.equal(homeTab(township), "Hamilton Township");
  assert.equal(township.regionName, "Northumberland County");
  assert.ok(township.feeds.length && !township.feeds.some((f) => city.feeds.some((g) => g.name === f.name)), "the city's newsrooms aren't the township's");
  assert.equal(councilPortal("Hamilton Township"), "https://hamilton.civicweb.net");
  assert.equal(councilPortal("Hamilton"), "https://pub-hamilton.escribemeetings.com");
});

test("a community or hamlet finds the town it is part of, and the row says why", () => {
  for (const [q, shows] of [
    ["Kanata", ["Ottawa (Kanata)"]], ["Bowmanville", ["Clarington (Bowmanville)"]], ["ancaster", ["Hamilton (Ancaster)"]],
    ["keswick", ["Georgina (Keswick)"]], ["orleans", ["Ottawa (Orl\u00e9ans)"]], ["jacksons point", ["Georgina (Jackson's Point)"]],
    ["Scarborough", ["Toronto (Scarborough)"]], ["Ravenswood", ["Lambton Shores (Ravenswood)"]], ["punkeydoodles", ["East Zorra-Tavistock (part of Punkeydoodles Corners)", "Perth East (part of Punkeydoodles Corners)", "Wilmot (part of Punkeydoodles Corners)"]],
    // On both sides of a boundary: both towns, and it says so
    ["Thornhill", ["Markham (part of Thornhill)", "Vaughan (part of Thornhill)"]],
    // Over the boundary, but what people there write too: after the town it's in
    ["Eganville", ["Bonnechere Valley (Eganville)", "North Algona Wilberforce (near Eganville)"]], ["Nobel", ["McDougall (Nobel)", "Carling (near Nobel)"]],
    ["Bancroft", ["Bancroft", "Carlow/Mayo (near Bancroft)", "Faraday (near Bancroft)", "Hastings Highlands (near Bancroft)"]],
    // A town's own name comes before a community's, even an exact one
    ["Richmond", ["Richmond Hill", "Ottawa (Richmond)"]], ["Madoc", ["Madoc", "Centre Hastings (Madoc)"]],
    ["Dundas", ["North Dundas", "South Dundas", "Hamilton (Dundas)"]],
    // The exact name before one that only starts that way
    ["Bright", ["Brighton", "Blandford-Blenheim (Bright)", "Sarnia (Bright's Grove)", "Lanark Highlands (Brightside)"]],
  ]) assert.deepEqual(rows(q), shows, q);
  assert.ok(rows("bowm").includes("Clarington (Bowmanville)"), "half typed is enough");
});

test("every place in the lists belongs to a town we have, and typing it finds that town", () => {
  const names = new Set(options.map((t) => t.name)), where = new Map();
  assert.ok(KNOWN.every((list) => Object.keys(list).every((town) => names.has(town))), `not in ontario-places.json: ${KNOWN.flatMap((l) => Object.keys(l)).filter((t) => !names.has(t))}`);
  for (const town of names) {
    const listed = KNOWN.flatMap((list) => list[town] || []);
    assert.equal(new Set(listed.map((x) => plain(placeOf(x)))).size, listed.length, `${town} lists a place twice`);
    for (const x of listed) {
      assert.match(x, /^(?:part of |near )?\p{Lu}[\p{L}'.,/\- ]+$/u, `${town}: "${x}"`);
      where.set(placeOf(x), [...(where.get(placeOf(x)) || []), { town, x }]);
      for (const q of [placeOf(x), plain(placeOf(x)), `${placeOf(x).toUpperCase()}, ON`]) {
        const { towns, guess } = search(q), row = towns.find((t) => t.name === town);
        assert.ok(row && !guess, `"${q}" should find ${town}`);
        assert.equal(row.via, x, q);
        // Before it come only towns with the word in their own name, or another place of exactly this name
        for (const above of towns.slice(0, towns.indexOf(row))) assert.ok(above.via ? plain(placeOf(above.via)) === plain(placeOf(x)) : ` ${plain(above.name)}`.includes(` ${plain(placeOf(x))}`), `"${q}" lists ${above.name} (${above.via}) before ${town}`);
      }
    }
  }
  for (const [place, list] of where) {
    // "part of" means there is another part, in another town we also list
    if (list.some(({ x }) => x.startsWith("part of "))) assert.ok(list.filter(({ x }) => x === `part of ${place}`).length > 1, `the other part of ${place}`);
    // "near" means it is in some other town, or is one
    if (list.some(({ x }) => x.startsWith("near "))) assert.ok(options.some((t) => ` ${plain(t.name)} `.includes(` ${plain(place)} `)) || list.some(({ x }) => !x.startsWith("near ")), `where ${place} is`);
  }
});

test("a region's name finds its towns when no town has it, after any community that does", () => {
  const peel = search("Peel");
  assert.deepEqual(peel.towns.map((t) => t.name), ["Brampton", "Caledon", "Mississauga"]);
  assert.equal(peel.area, 3);
  // A village in West Grey, and the region
  assert.deepEqual(rows("Durham"), ["West Grey (Durham)", "Ajax", "Brock", "Clarington", "Oshawa", "Pickering", "Scugog", "Uxbridge", "Whitby"]);
  assert.equal(search("Durham").area, 8);
  // Part of Toronto, a hamlet on the Grand River, and the region
  assert.deepEqual(rows("York"), ["Toronto (York)", "Haldimand (York)", "Aurora", "East Gwillimbury", "Georgina", "King", "Markham", "Newmarket", "Richmond Hill", "Vaughan", "Whitchurch-Stouffville"]);
  assert.equal(search("York").area, 9);
  // In the region and matched already: listed once
  assert.deepEqual(rows("Haliburton"), ["Dysart et al (Haliburton)", "Algonquin Highlands", "Highlands East", "Minden Hills"]);
  assert.equal(search("Haliburton").area, 3);
  // A region of one town is that town
  assert.deepEqual([rows("Prince Edward County"), search("Prince Edward County").area], [["Prince Edward"], 0]);
  for (const q of ["Niagara", "Ottawa", "Peterborough", "Kanata", "zzzz", ""]) assert.equal(search(q).area, 0, `"${q}" is not a region here`);
});

test("the kind of place, the province and small slips don't get in the way", () => {
  for (const [q, first] of [["Norfolk County", "Norfolk"], ["Township of King", "King"], ["Town of the Blue Mountains", "The Blue Mountains"], ["Mississauga, Ontario", "Mississauga"], ["Kanata, ON", "Ottawa (Kanata)"], ["Hamilton Twp", "Hamilton"]]) {
    assert.equal(rows(q)[0], first, q);
    assert.ok(!search(q).guess, `"${q}" isn't a slip`);
  }
  for (const [q, shows] of [["St. Catherines", "St. Catharines"], ["Missisauga", "Mississauga"], ["Ottowa", "Ottawa"], ["Vaughn", "Vaughan"], ["Kitchner", "Kitchener"], ["New Market", "Newmarket"], ["stoufville", "Whitchurch-Stouffville"], ["Lodnon", "London"], ["Stony Creek, ON", "Hamilton (Stoney Creek)"]]) {
    assert.deepEqual(rows(q), [shows], q);
    assert.equal(search(q).guess, true, `"${q}" is owned up to as a guess`);
  }
  for (const q of ["qqqqq", "xx", "Montreal"]) assert.deepEqual(rows(q), [], q);
});

test("an unknown town falls back to the default rather than failing", () => {
  assert.equal(resolveTown("no-such-town").slug, "newmarket");
});

test("region and homepage notes refer to newsrooms that exist", () => {
  const known = new Set([
    ...publisherFeeds().map((f) => f.name.match(/\(([^)]*)\)$/)?.[1] ?? f.name),
    ...SOURCES.map((s) => s.name),
    ...localNewsrooms().map((n) => n.name),
  ]);
  const stale = [...Object.keys(NEWSROOM_REGION), ...Object.keys(HOMEPAGE_OVERRIDE)].filter((n) => !known.has(n));
  assert.deepEqual(stale, [], "left behind after a newsroom was renamed or removed");
  const noRegion = localNewsrooms().filter((n) => !NEWSROOM_REGION[n.name]).map((n) => n.name);
  assert.deepEqual(noRegion, [], "local newsrooms the About page can't place in a region");
  const unknownRegions = [...new Set(Object.values(NEWSROOM_REGION))].filter((r) => !REGION_ORDER.includes(r));
  assert.deepEqual(unknownRegions, []);
});

test("standing sources have a place and a colour", () => {
  for (const s of SOURCES) {
    assert.ok(["Toronto", "Ontario", "Canada"].includes(s.place), `${s.name}: place ${s.place}`);
    assert.match(s.color || "", /^#[0-9A-Fa-f]{6}$/, `${s.name}: colour`);
  }
});

test("the About page's standing list matches the sources", () => {
  // app/home.js keeps its own copy (with funding labels) for the About page.
  const page = readFileSync(new URL("../app/home.js", import.meta.url), "utf8");
  const block = page.slice(page.indexOf("const PUBLISHERS = ["), page.indexOf("];", page.indexOf("const PUBLISHERS = [")));
  const onAbout = [...block.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(onAbout, SOURCES.map((s) => s.name).sort());
});

test("an Editor's Pick's Subscription tag agrees with its newsroom's own rule", () => {
  // The Trillium files free stories under /news/ and subscriber ones under
  // /insider-news/; a pick tagged by hand once contradicted that.
  for (const p of PICKS) {
    const rule = isPaywalled({ name: p.source }, p.url);
    if (rule) assert.equal(Boolean(p.paywall), true, `${p.url} is subscriber-only by ${p.source}'s rule`);
    else if (["The Trillium", "Toronto Star"].includes(p.source)) assert.equal(Boolean(p.paywall), false, `${p.url} is free by ${p.source}'s rule`);
  }
});

test("Editor's Picks are well formed", () => {
  for (const p of PICKS) {
    assert.ok(isHttps(p.url), `pick url: ${p.url}`);
    assert.ok(p.title && p.source, `pick needs a title and source: ${p.url}`);
    assert.ok(Number.isFinite(Date.parse(p.published)), `published date: ${p.url}`);
    if (p.until) assert.ok(Number.isFinite(Date.parse(p.until)), `until date: ${p.url}`);
    if (p.image) assert.ok(isHttps(p.image), `image: ${p.url}`);
  }
});

test("no town's page address is taken by another part of the site", () => {
  const taken = new Set(["api", "go", "icons", "web-app-manifest", "sitemap.xml", "robots.txt", "favicon.ico", "_next", "_vercel"]);
  const clash = pickerOptions().map((t) => t.slug).filter((s) => taken.has(s));
  assert.deepEqual(clash, []);
  const slugs = pickerOptions().map((t) => t.slug);
  assert.equal(new Set(slugs).size, slugs.length, "two towns share an address");
});

test("a pick added since Dec 21 2026 was at most 14 days old that day, and dated as added", async () => {
  const { PICKS, PICK_MAX_AGE_DAYS } = await import("../app/lib/picks.js");
  assert.equal(PICK_MAX_AGE_DAYS, 14);
  for (const p of PICKS.filter((x) => x.added)) {
    assert.match(p.added, /^\d{4}-\d{2}-\d{2}$/, p.url);
    const age = (Date.parse(`${p.added}T23:59:59-05:00`) - Date.parse(p.published)) / 86400000;
    assert.ok(age >= 0 && age <= PICK_MAX_AGE_DAYS + 1, `${p.url} was ${age.toFixed(1)} days old when added`);
  }
});

test("the newest pick is featured in the main feed for its first 7 days as a pick", async () => {
  const { featuredPick } = await import("../app/lib/picks.js");
  const day = 86400000, now = Date.parse("2026-12-21T17:00:00Z");
  const list = [
    { url: "older", published: "2026-12-01T09:00:00Z" },
    { url: "batch-a", published: "2026-12-12T09:00:00Z", added: "2026-12-21" },
    { url: "batch-b", published: "2026-12-19T09:00:00Z", added: "2026-12-21" },
  ];
  // The latest batch, and in it the most recently published
  assert.equal(featuredPick(now, list)?.url, "batch-b");
  assert.equal(featuredPick(now + 6 * day, list)?.url, "batch-b");
  // unless another of the batch is marked to be the one; a later batch still comes first
  const chosen = [{ ...list[1], featured: true }, list[2]];
  assert.equal(featuredPick(now, chosen)?.url, "batch-a");
  assert.equal(featuredPick(now + 2 * day, [...chosen, { url: "next", published: "2026-12-20T09:00:00Z", added: "2026-12-23" }])?.url, "next");
  // After a week as a pick, nothing is featured
  assert.equal(featuredPick(now + 8 * day, list), null);
  // Without an added date it counts from publication
  assert.equal(featuredPick(Date.parse("2026-12-05T12:00:00Z"), list.slice(0, 1))?.url, "older");
  assert.equal(featuredPick(Date.parse("2026-12-09T12:00:00Z"), list.slice(0, 1)), null);
  // A pick dated in the future isn't featured early
  assert.equal(featuredPick(Date.parse("2026-12-20T12:00:00Z"), [{ url: "x", published: "2026-12-19T09:00:00Z", added: "2026-12-21" }]), null);
});

test("a pick moves from the top to Past picks after 60 days, or after its own end date", async () => {
  const { currentPicks, pastPicks, PICKS, PICKS_DAYS } = await import("../app/lib/picks.js");
  assert.equal(PICKS_DAYS, 60);
  const now = Date.now();
  for (const p of PICKS) {
    const inTop = currentPicks(now).includes(p), below = pastPicks(now).includes(p);
    assert.ok(!(inTop && below), `${p.url} is in both lists`);
    const age = (now - Date.parse(p.published)) / 86400000;
    if (!p.until && age >= 0 && age < PICKS_DAYS - 1) assert.ok(inTop, `${p.url} left the top early`);
    if (!p.until && age > PICKS_DAYS + 1) assert.ok(below, `${p.url} should be in Past picks`);
  }
  const later = now + 400 * 86400000;
  assert.equal(currentPicks(later).length, 0);
  assert.equal(pastPicks(later).length, PICKS.length);
});

test("the About page says who owns each newsroom, and says nothing for the seven not confirmed", () => {
  const all = new Map(localNewsrooms().map((n) => [n.name, n]));
  assert.deepEqual([...all.values()].filter((n) => !n.owner).map((n) => n.name).sort(),
    ["Countylive", "Kawartha411", "The Highlander", "The Meaford Independent", "The Temiskaming Speaker", "Wellington Advertiser", "West Nipissing This Week"]);
  for (const n of all.values()) if (/^My .+ Now$/.test(n.name)) assert.equal(n.owner, "Vista Radio", n.name);
  assert.equal(all.get("Pembroke Today").owner, "My Broadcasting Corporation");
  assert.equal(all.get("The Napanee Beaver").note, "owned by Adam Prudhomme");
  assert.equal(all.get("CityNews Kitchener").owner, "Rogers Sports & Media");
  // `owner` for a company or a family, `ownedBy` for people: never both
  for (const p of PUBLISHERS) assert.ok(!(p.owner && p.ownedBy), p.name);
});
