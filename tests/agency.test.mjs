/* News agency copy: told by its byline, by the section a daily files it in,
   and, at the National Observer, by the summary it comes without. Bylines,
   links and headlines are real ones from December 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { creditedToAgency, aboutOntario, agencyReader, NOT_IN_HEADLINES } from "../app/lib/agency.js";
import { buildArticles } from "../app/lib/articles.js";
import { shouldSkip } from "../app/lib/filters.js";
import { bucketFor } from "../app/lib/archive.js";
import { publisherFeeds } from "../app/lib/towns.js";
import { SOURCES } from "../app/lib/sources.js";
import PLACES from "../app/lib/ontario-places.json" with { type: "json" };

const feedOf = (name) => { const f = publisherFeeds().find((x) => x.name.includes(name)); return { ...f, name }; };
const standard = feedOf("St. Catharines Standard");
const observer = SOURCES.find((s) => s.name === "National Observer");
const at = "2026-12-28T12:00:00Z";

test("a byline that names an agency", () => {
  for (const by of ["The Canadian Press", "Wolfgang Depner The Canadian Press", "The Associated Press", "Claire Savage () The Associated Press",
    "Maggie Mullen/wyofile The Associated Press", "Andrea Rodríguez, Dánica Coto And Ariel Fernández The Associated Press", "Jane Doe, The Canadian Press",
    "Agence France Presse", "Thomson Reuters", "La Presse Canadienne", "Canadian Press", "Sharif Hassan, The Canadian Press",
    "The Canadian Press and The Associated Press", "Jane Doe, The Canadian Press, and The Associated Press"]) assert.equal(creditedToAgency({ creator: by }), true, by);
  for (const by of ["mbarker@niagaradailies.com (Matthew P. Barker)", "Keith Dempsey, Local Journalism Initiative Reporter Brockville Recorder & Times",
    "Marco Fortier — Le Devoir", "Kyle Duggan", "CBC News", "Jane Doe, with files from The Canadian Press", "Jane Doe with a file from Reuters",
    "Jeremy Simes, Be Giant and The Canadian Press", "TorontoToday Staff and The Canadian Press", "Jane Doe & Reuters", "", undefined])
    assert.equal(creditedToAgency({ creator: by }), false, String(by));
  assert.equal(creditedToAgency({ author: "The Canadian Press" }), true, "in the author field");
});

test("about Ontario: its section or its headline, not everyday words or a namesake", () => {
  const says = (title, link = "https://www.stcatharinesstandard.ca/business/x/article_1.html") => aboutOntario({ title, link });
  for (const t of ["Parts of Ontario will get 'way above average' highs just before Christmas", "Toronto approves new parking levy, hotel tax hike as it faces $1.1B budget crunch",
    "Ford government eyeing plan to cram 4 inmates in 2-person cells", "More than 200 youths involved in Boxing Day disturbances at Mississauga mall", "Man dies in London, Ont., house fire",
    "Queen's Park returns in February", "Sault Ste. Marie steel plant cuts jobs"]) assert.equal(says(t), true, t);
  for (const t of ["Pickleball surges in Asia with online cool, personal connections and financial incentives", "Bob Rae urges Ottawa to take stronger stance against U.S. intervention in Cuba",
    "At least 12 hurt in London bus crash", "Hearst to buy Texas papers", "Quebec's minority government faces a delicate balancing act in 2027", "A tiny king and the marathon", "People don't want it"])
    assert.equal(says(t), false, t);
  assert.equal(says("Firefighter survives fall from roof while fighting Danforth blaze overnight", "https://www.stcatharinesstandard.ca/news/ontario/x/article_1.html"), true, "by its section");
  const names = new Set(PLACES.places.map(([n]) => n));
  assert.deepEqual([...NOT_IN_HEADLINES].filter((n) => !names.has(n)), [], "a misspelled place");
});

test("any newsroom's story credited to an agency goes, unless it's about Ontario or, in a town's paper, about a town", () => {
  const story = (title, contentSnippet = "", link = "https://www.barrietoday.com/local-news/x-13174006", creator = "The Canadian Press") => ({ title, contentSnippet, creator, isoDate: at, link });
  const shows = (src, ...it) => buildArticles(src, [story(...it)]).length === 1;
  const barrie = feedOf("Barrie Today"), burlington = feedOf("Burlington Today"), today = SOURCES.find((s) => s.name === "TorontoToday");
  for (const src of [barrie, today]) {
    assert.equal(shows(src, "US launches airstrikes on Cuba", "U.S. President Donald Trump says the strikes hit military targets"), false, src.name);
    assert.equal(shows(src, "Canada 'deeply concerned' by U.S. airstrikes on Cuba: Carney", "OTTAWA — Prime Minister Mark Carney says Canada is watching"), false, "filed from Ottawa isn't about it");
    assert.equal(shows(src, "Number of people who received MAID increased 8% in 2025", "TORONTO - A new Health Canada report says"), false, "nor filed from Toronto");
    assert.equal(shows(src, "A wave of local moratoriums is testing Ontario's AI data centre push"), true);
    assert.equal(shows(src, "Officer hurt in crash on Highway 401", "The OPP say"), true);
    assert.equal(shows(src, "Three people hurt in overnight fire", "TORONTO — Firefighters in Scarborough were called at 2 a.m."), true, "by its summary");
    assert.equal(shows(src, "US launches airstrikes on Cuba", "", undefined, "Jane Doe"), true, "a story by its own reporter isn't the agency's");
  }
  assert.equal(shows(today, "Firefighter hurt fighting four-alarm blaze", "", "https://www.torontotoday.ca/local/crime-emergency-services/x-1"), true, "by its section");
  assert.equal(shows(barrie, "Lack of snow doesn't mean you should skip winter tires: expert", "", "https://www.barrietoday.com/local-news/lack-of-snow-in-southern-ontario-doesnt-mean-you-should-skip-winter-tires-1"), true, "by the headline it had first");
  assert.equal(shows(burlington, "Burlington teacher wins national award"), true, "in Burlington's paper, Burlington is this one");
  assert.equal(shows(today, "Burlington bakery wins best croissant in Vermont"), false, "in Toronto's it may not be");
});

test("the independents on Village Media's system get its rules, and only they do", () => {
  const skip = (src, path) => shouldSkip(src, { link: `https://x.ca${path}`, title: "A story" });
  for (const name of ["Oakville News", "Niagara-on-the-Lake Local"]) {
    const src = feedOf(name);
    for (const p of ["/national-news/x-1", "/world-news/x-1", "/local-sports/x-1"]) assert.equal(skip(src, p), true, `${name} ${p}`);
    for (const p of ["/local-news/x-1", "/the-trillium/x-1", "/police-beat/x-1"]) assert.equal(skip(src, p), false, `${name} ${p}`);
    assert.equal(src.owner, null, "still an independent");
  }
  // APTN files its own reporting under /national-news/
  assert.equal(skip(SOURCES.find((s) => s.name === "APTN News"), "/national-news/x"), false);
});

test("a Torstar daily keeps its own sections and Ontario, and nothing else", () => {
  const link = (p) => `https://www.stcatharinesstandard.ca/${p}/x/article_1.html`;
  const skip = (p, title = "A story") => shouldSkip(standard, { link: link(p), title });
  for (const p of ["news/niagara-region", "news/council", "news/crime", "business/niagara-region", "life/niagara-region"]) assert.equal(skip(p), false, p);
  // Not asked for, but one that comes along, or is stored already, is about Ontario
  for (const p of ["news/ontario", "politics/provincial", "thestar/news/ontario"]) assert.equal(skip(p), false, p);
  for (const p of ["business", "life", "life/health-wellness", "politics", "politics/federal", "news", "news/world/africa", "news/canada", "sports/hockey", "sports/niagara-region"]) assert.equal(skip(p), true, p);
  assert.equal(skip("politics", "A wave of local moratoriums is testing Ontario's AI data centre push"), false);
  assert.equal(skip("news", "Texas Association of Basketball Coaches high school rankings"), true);
  assert.equal(skip("sports/hockey", "Leafs lose again in Toronto"), true, "sports are left out wherever they're about");
  // Metroland's weeklies have no agency feed: their few local stories filed there stay
  const weekly = feedOf("Niagara This Week");
  assert.equal(shouldSkip(weekly, { link: "https://www.niagarathisweek.com/entertainment/books/x/article_1.html", title: "Fort Erie author's 1st book set in the Rose City" }), false);
});

test("what a daily answers with is its own, wherever it's filed, unless an agency wrote it", () => {
  const examiner = feedOf("Peterborough Examiner"), copies = [];
  const it = (path, title, creator, contentSnippet) => ({ title, creator, contentSnippet, isoDate: at, link: `https://www.thepeterboroughexaminer.com/${path}/x${title.length}/article_1.html` });
  const got = buildArticles(examiner, [
    it("news", "Fenelon Falls theatre gets former bank building as year-round home", "cwhitnall@mykawartha.com (Catherine Whitnall)"),
    it("news/peterborough-region", "Council meets on Monday", "newsroom@peterboroughdaily.com (Examiner Staff)"),
    it("news/canada", "Canadian Blood Services responding to cybersecurity breach", "Nicole Ireland The Canadian Press"),
    it("news", "Five things about how a doctor facing misconduct allegations got a licence", "Tori Fitzpatrick The Canadian Press"),
    it("sports/hockey", "Petes win in overtime", "sports@peterboroughdaily.com (Examiner Staff)"),
    it("news/ontario", "Teen arrested in Etobicoke home invasion", "The Canadian Press"),
    it("news", "Nursing home chain settles class action", "The Canadian Press", `${"A judge has approved the deal between families and the company. ".repeat(4)}It covers four homes in Peterborough.`),
  ], { agencyCopies: copies });
  assert.deepEqual(got.map((a) => a.title.slice(0, 14)), ["Fenelon Falls ", "Council meets ", "Teen arrested ", "Nursing home c"]);
  assert.deepEqual(got.map((a) => Boolean(a.own)), [true, false, true, true], "marked where its address would give it away later");
  // Read back from storage, where summaries are cut short, all four still show
  for (const a of got) assert.equal(shouldSkip(examiner, { ...a, description: a.description?.slice(0, 200) }), false, a.title);
  assert.equal(copies.length, 2, "and the collector hears which two were the agency's");
  assert.ok(copies.every((link) => /thepeterboroughexaminer\.com\/news/.test(link)));
});

test("every Torstar daily is asked for its own sections, once, and keeps its shelf", () => {
  const dailies = publisherFeeds().filter((f) => f.sections);
  assert.deepEqual([...new Set(dailies.map((f) => f.name.match(/\(([^)]*)\)$/)[1]))].sort(),
    ["Niagara Falls Review", "Peterborough Examiner", "St. Catharines Standard", "The Chronicle-Journal", "The Hamilton Spectator", "Waterloo Region Record", "Welland Tribune"]);
  for (const f of dailies) {
    assert.equal(f.urls.length, 1, `${f.name}: no second address that brings the agency's feed back`);
    assert.ok(!/c=news\*/.test(f.urls[0]) && !/ontario/.test(f.urls[0]), f.name);
    const host = new URL(f.urls[0]).host;
    assert.equal(bucketFor(f), bucketFor({ urls: [`https://${host}/search/?f=rss&t=article&l=30&s=start_time&sd=desc&c=news*`] }), `${f.name}: a month of stories would be orphaned`);
  }
});

const own = (title, creator, summary = "What the story found.") => ({ title, creator, contentSnippet: summary, isoDate: at, link: `https://www.nationalobserver.com/2026/12/28/news/${title.toLowerCase().replace(/[^a-z]+/g, "-")}` });
const wire = (title, creator) => own(title, creator, "");
const FEED = [
  own("In low-key announcement, feds extend salmon farm ban deadline again to 2034", "Cloe Logan"),
  own("Kevin O’Leary’s Wonder Valley data centre needs as much power as the rest of Alberta", "Marc Fawcett-Atkinson"),
  own("One third of Canadians optimistic about the new year: poll", "The Canadian Press"),
  wire("PEI premier not planning early election call despite polling drop, party unrest", "The Canadian Press"),
  wire("Bob Rae urges Ottawa to take stronger stance against U.S. intervention in Cuba", "Kyle Duggan"),
  wire("Parts of Ontario will get 'way above average' highs just before Christmas", "The Canadian Press"),
  wire("Feds quietly drop a second deadline", "Cloe Logan"),
];

test("the National Observer's own stories stay, the agency's go", () => {
  const got = buildArticles(observer, FEED);
  assert.deepEqual(got.map((a) => a.title.slice(0, 22)), ["In low-key announcemen", "Kevin O’Leary’s Wonder", "Parts of Ontario will ", "Feds quietly drop a se"]);
  assert.deepEqual(got.map((a) => Boolean(a.own)), [false, false, false, true], "one of its writers' stories without a summary is marked its own");
  // Another newsroom's feed isn't judged by its summaries
  assert.equal(buildArticles({ name: "The Maple", place: "Canada" }, FEED.slice(4, 5)).length, 1);
});

test("if the National Observer's feed loses its summaries, nothing is left out for lacking one", () => {
  const bare = FEED.map((it) => ({ ...it, contentSnippet: "" }));
  const got = buildArticles(observer, bare);
  assert.equal(got.length, 5, "all but the two credited to the agency by name");
  assert.ok(got.filter((a) => !/Ontario/.test(a.title)).every((a) => a.own), "and they stay once stored");
});

test("stories stored before bylines were read: the same rule, by what was kept", () => {
  const skip = (a) => shouldSkip(observer, { link: "https://www.nationalobserver.com/2026/12/28/news/x", ...a });
  assert.equal(skip({ title: "Snow and ice pellets expected across much of Quebec" }), true);
  assert.equal(skip({ title: "Snow and ice pellets expected across much of Quebec", own: true }), false);
  assert.equal(skip({ title: "Zooming in on marine heat", description: "How do marine heatwaves affect life?" }), false);
  assert.equal(skip({ title: "Parts of Ontario will get highs" }), false);
  assert.equal(skip({ title: "Steven Guilbeault can’t have it both ways", link: "https://www.nationalobserver.com/2026/12/23/opinion/x" }), false, "only its news section");
  assert.equal(shouldSkip({ name: "The Breach" }, { link: "https://breachmedia.ca/news/x", title: "A story with no summary" }), false);
});
