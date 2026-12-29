import PLACES from "./ontario-places.json";
import { PUBLISHERS, KINGSTONIST_API, dailySections } from "./publishers";
import { SOURCES } from "./sources";

/* ---- Where the reader lives ----
   Two separate things, deliberately kept apart:

   1. WHICH PLACES EXIST. Every municipality in Ontario — 414 of them — with
      the census division it belongs to. Two are called Hamilton: the city, and
      a township by Cobourg, listed as Hamilton Township. This is public
      record, it barely changes, and it ships as a file
      (app/lib/ontario-places.json, 8 KB). No API, no key, no per-keystroke
      billing, and nothing about the reader is sent anywhere to look their
      town up. That last point matters: the About page promises their town
      never leaves their browser, and a third-party autocomplete would quietly
      break that promise.

   2. WHO COVERS THEM. Which newsroom actually reports on a place. Nobody
      publishes this — it is editorial work, and it is the part that is
      genuinely ours. It lives below, and it grows as we add outlets.

   A reader's local news is resolved in three steps, most specific first:
     their town's own paper  →  their region's paper  →  nothing local.

   The third case is real and we say so rather than showing an empty tab.
   It also tells us where to add a publisher next. ---- */

// Village Media runs local news sites across Ontario on the same software,
// so their feeds follow one URL pattern. The extra URLs are fallbacks.
function villageMedia(name, host, color) {
  return {
    name,
    /* The main /rss is 20 items, and on a typical morning 17 of them are
       Canadian Press wire copy that the filters rightly drop — so it reaches
       back five hours and leaves two or three local stories. Newmarket's tab
       was showing three stories in every range for exactly this reason.
       /rss/local-news is the same 20 items drawn only from local sections,
       reaching back a day and a half. TorontoToday calls its section
       "local". /rss stays last as the fallback. */
    urls: [`https://www.${host}/rss/local-news`, `https://www.${host}/rss/local`, `https://www.${host}/rss`],
    color,
    kind: "village", // these carry syndicated wire copy that gets filtered out
    owner: "Village Media",
  };
}

/* Metroland's portals — DurhamRegion, YorkRegion, Simcoe.com and the rest —
   publish no /feed or /rss at all, which is why an earlier sweep wrote the
   whole chain off. They run on BLOX, whose search endpoint will return its
   results as RSS, and that is a real feed: fresh, complete, and sectionable.

   `c=` scopes it to a section. Every portal files its towns under
   /ontario-communities/<town>, so a town section is a genuine town-level
   feed rather than a region-wide one — which is what makes Ajax or Georgina
   a tier-1 town rather than a reader inheriting the whole region.

   One trap worth recording: each portal advertises an RSS link in its own
   <head>, and on DurhamRegion that advertised feed last published in 2021.
   The advertised feed is not the working feed. These URLs are the ones that
   answered with today's date. */
function metroland(name, host, color, section, owner = "Metroland Media (Torstar)", paywall = false, sections = null) {
  const q = "f=rss&t=article&l=30&s=start_time&sd=desc";
  /* A daily, asked for its own sections and nothing else (see dailySections
     in publishers.js), and for twice as many: their platform once went 34
     hours without answering us. Its shelf keeps the name it had when it was
     asked for "news". */
  if (sections) return {
    name, color, owner, sections,
    urls: [`https://www.${host}/search/?${q.replace("l=30", "l=60")}&c=${sections.map((s) => `${encodeURIComponent(s)}*`).join(",")}`],
    shelfAs: `https://www.${host}/search/?${q}&c=news*`,
    kind: "metroland",
    ...(paywall ? { paywall: true } : {}),
  };
  return {
    name,
    /* Always scoped to a section, never the bare search. The unscoped feed
       on DurhamRegion came back 24 volunteer listings and 19 GlobeNewswire
       press releases to 7 news stories — 86% of it not reporting at all.
       `c=` is a filter the publisher applies before sending, which beats any
       rule we could write afterwards, so it is the only form we ask for.

       A town's paper is its own section and nothing else. Until December
       29, 2026 a refused request ("too many requests") was followed by one
       for the region's news, filed as the town's: 381 stories a month in
       Pickering's tab, 27 of them Pickering's. A refused hour is now just
       missed (each section is answered 6 to 14 times a day), and a town with
       nothing in the week shows its region's newsroom, under the region's
       name. Sixty at a time also gives these a shelf of their own, clear of
       the region's stories filed before. */
    urls: [section
      ? `https://www.${host}/search/?${q.replace("l=30", "l=60")}&c=${encodeURIComponent(section)}*`
      : `https://www.${host}/search/?${q}&c=news*`],
    color,
    kind: "metroland",
    owner,
    ...(paywall ? { paywall: true } : {}),
  };
}

// A town section on a Metroland portal, named for the town itself.
function metrolandTown(portalName, host, color, section) {
  return metroland(portalName, host, color, section);
}

function feed(name, urls, color) {
  return { name, urls, color };
}

/* Towns with a newsroom of their own, keyed by the municipality's exact name
   as it appears in ontario-places.json. */
const TOWN_FEEDS = {
  "Newmarket": [villageMedia("Newmarket Today", "newmarkettoday.ca", "#1A73E8")],
  "Toronto": [villageMedia("TorontoToday", "torontotoday.ca", "#0F7B6C")],
  "Barrie": [villageMedia("Barrie Today", "barrietoday.com", "#B5651D")],
  "Bradford West Gwillimbury": [villageMedia("Bradford Today", "bradfordtoday.ca", "#C46A3A")],
  "Innisfil": [villageMedia("Innisfil Today", "innisfiltoday.ca", "#A85A2B")],
  "Orillia": [villageMedia("Orillia Matters", "orilliamatters.com", "#96551F")],
  "Collingwood": [villageMedia("Collingwood Today", "collingwoodtoday.ca", "#8A5E3C")],
  "Midland": [villageMedia("Midland Today", "midlandtoday.ca", "#7D5A41")],
  "Cambridge": [villageMedia("Cambridge Today", "cambridgetoday.ca", "#6B4AA8")],
  // Kitchener Today is now CityNews Kitchener: kitchenertoday.com redirects
  // to kitchener.citynews.ca, so its old feed addresses answered with the new
  // site's home page — the "malformed XML" this used to fail on. The new
  // site's Local News section has a feed of its own; its main feed is mostly
  // national and world wire copy.
  "Kitchener": [{ ...feed("CityNews Kitchener", ["https://kitchener.citynews.ca/category/local/feed/"], "#5B3E96"), owner: "Rogers Sports & Media" }],
  "Guelph": [villageMedia("Guelph Today", "guelphtoday.com", "#8C2F39")],
  "Thorold": [villageMedia("Thorold News", "thoroldnews.com", "#1F7A8C")],
  "Greater Sudbury": [villageMedia("Sudbury.com", "sudbury.com", "#2E5E4E")],
  "Sault Ste. Marie": [villageMedia("SooToday", "sootoday.com", "#3D5A80")],
  "North Bay": [villageMedia("BayToday", "baytoday.ca", "#1D6A96")],
  "Timmins": [villageMedia("TimminsToday", "timminstoday.com", "#7A4E2D")],
  "Elliot Lake": [villageMedia("Elliot Lake Today", "elliotlaketoday.com", "#4A6D8C")],
  // ottawamatters.com is a Rogers site, not a Village Media one, and has no
  // /local/feed. CBC Ottawa is the free, credible equivalent.
  /* ---- Metroland town sections (verified 2026-09-22) ----
     Each of these is that town's own section feed on its regional portal,
     so the reader gets their municipality, not the whole region. ---- */
  "Ajax": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/ajax")],
  "Whitby": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/whitby")],
  "Oshawa": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/oshawa")],
  "Pickering": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/pickering")],
  "Clarington": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/clarington")],
  "Uxbridge": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/uxbridge")],
  "Brock": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/brock")],
  "Scugog": [metrolandTown("DurhamRegion", "durhamregion.com", "#B03A5B", "ontario-communities/port-perry")],

  "Aurora": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/aurora")],
  "East Gwillimbury": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/east-gwillimbury")],
  "Georgina": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/georgina")],
  "King": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/king")],
  "Markham": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/markham")],
  "Richmond Hill": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/richmond-hill")],
  "Whitchurch-Stouffville": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/stouffville")],
  "Vaughan": [metrolandTown("YorkRegion.com", "yorkregion.com", "#2B6CB0", "ontario-communities/vaughan")],

  "Clearview": [metrolandTown("Simcoe.com", "simcoe.com", "#B5651D", "ontario-communities/stayner")],
  "New Tecumseth": [metrolandTown("Simcoe.com", "simcoe.com", "#B5651D", "ontario-communities/alliston")],
  "Wasaga Beach": [metrolandTown("Simcoe.com", "simcoe.com", "#B5651D", "ontario-communities/wasaga")],

  "Burlington": [metrolandTown("InsideHalton", "insidehalton.com", "#2F7A5A", "ontario-communities/burlington")],
  "Milton": [metrolandTown("InsideHalton", "insidehalton.com", "#2F7A5A", "ontario-communities/milton")],
  "Oakville": [metrolandTown("InsideHalton", "insidehalton.com", "#2F7A5A", "ontario-communities/oakville")],

  "Bracebridge": [metrolandTown("MuskokaRegion", "muskokaregion.com", "#4F7942", "ontario-communities/bracebridge")],
  "Gravenhurst": [metrolandTown("MuskokaRegion", "muskokaregion.com", "#4F7942", "ontario-communities/gravenhurst")],
  "Huntsville": [metrolandTown("MuskokaRegion", "muskokaregion.com", "#4F7942", "ontario-communities/huntsville")],

  "Fort Erie": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/fort-erie")],
  "Grimsby": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/grimsby")],
  "Niagara Falls": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/niagara-falls")],
  "Niagara-on-the-Lake": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/niagara-on-the-lake")],
  "Port Colborne": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/port-colborne")],
  "St. Catharines": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/st-catharines")],
  "Welland": [metrolandTown("Niagara This Week", "niagarathisweek.com", "#1F7A8C", "ontario-communities/welland")],

  "Brighton": [metrolandTown("NorthumberlandNews", "northumberlandnews.com", "#7A4E2D", "ontario-communities/brighton")],
  "Orangeville": [metrolandTown("Orangeville.com", "orangeville.com", "#96551F", "ontario-communities/orangeville")],

  "Smiths Falls": [metrolandTown("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C", "ontario-communities/smiths-falls")],
  "Carleton Place": [metrolandTown("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C", "ontario-communities/carleton-place-almonte")],
  "Mississippi Mills": [metrolandTown("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C", "ontario-communities/carleton-place-almonte")],
  "Renfrew": [metrolandTown("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C", "ontario-communities/renfrew")],
  "Arnprior": [metrolandTown("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C", "ontario-communities/arnprior")],
  "North Grenville": [metrolandTown("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C", "ontario-communities/kemptville")],

  "Brampton": [metroland("Brampton Guardian", "bramptonguardian.com", "#A63D40")],
  "Caledon": [metroland("Caledon Enterprise", "caledonenterprise.com", "#A63D40")],
  "Mississauga": [metroland("Mississauga.com", "mississauga.com", "#A63D40")],
  "Hamilton": [metroland("The Hamilton Spectator", "thespec.com", "#8C2F39", null, "Torstar (NordStar Capital)", true, dailySections("hamilton-region"))],
  "Parry Sound": [metroland("ParrySound.com", "parrysound.com", "#3D5A80")],
  "Waterloo": [metroland("Waterloo Chronicle", "waterloochronicle.ca", "#6B4AA8")],

  "Ottawa": [{ ...feed("CBC Ottawa", ["https://www.cbc.ca/cmlink/rss-canada-ottawa", "https://www.cbc.ca/webfeed/rss/rss-canada-ottawa"], "#A63D40"), owner: "CBC/Radio-Canada", desk: "ottawa" }],
};

/* Regions with a newsroom that covers the whole area. Keyed by census
   division, so every municipality in that division inherits it. `label` is
   what the tab is called, because "York" on its own means little. */
const DIVISION_FEEDS = {
  "York": { label: "York Region", feeds: [villageMedia("Newmarket Today", "newmarkettoday.ca", "#1A73E8")] },
  "Toronto": { label: "Toronto", feeds: [villageMedia("TorontoToday", "torontotoday.ca", "#0F7B6C")] },
  "Simcoe": { label: "Simcoe County", feeds: [villageMedia("Barrie Today", "barrietoday.com", "#B5651D")] },
  "Waterloo": { label: "Waterloo Region", feeds: [villageMedia("Cambridge Today", "cambridgetoday.ca", "#6B4AA8")] },
  "Wellington": { label: "Wellington County", feeds: [villageMedia("Guelph Today", "guelphtoday.com", "#8C2F39")] },
  "Niagara": { label: "Niagara Region", feeds: [villageMedia("Thorold News", "thoroldnews.com", "#1F7A8C")] },
  "Greater Sudbury": { label: "Greater Sudbury", feeds: [villageMedia("Sudbury.com", "sudbury.com", "#2E5E4E")] },
  "Algoma": { label: "Algoma District", feeds: [villageMedia("SooToday", "sootoday.com", "#3D5A80")] },
  "Nipissing": { label: "Nipissing District", feeds: [villageMedia("BayToday", "baytoday.ca", "#1D6A96")] },
  "Cochrane": { label: "Cochrane District", feeds: [villageMedia("TimminsToday", "timminstoday.com", "#7A4E2D")] },
  "Durham": { label: "Durham Region", feeds: [metroland("DurhamRegion", "durhamregion.com", "#B03A5B")] },
  "Halton": { label: "Halton Region", feeds: [metroland("InsideHalton", "insidehalton.com", "#2F7A5A")] },
  "Peel": { label: "Peel Region", feeds: [metroland("Mississauga.com", "mississauga.com", "#A63D40")] },
  "Hamilton": { label: "Hamilton", feeds: [metroland("The Hamilton Spectator", "thespec.com", "#8C2F39", null, "Torstar (NordStar Capital)", true, dailySections("hamilton-region"))] },
  "Muskoka": { label: "Muskoka", feeds: [metroland("MuskokaRegion", "muskokaregion.com", "#4F7942")] },
  "Dufferin": { label: "Dufferin County", feeds: [metroland("Orangeville.com", "orangeville.com", "#96551F")] },
  "Northumberland": { label: "Northumberland County", feeds: [metroland("NorthumberlandNews", "northumberlandnews.com", "#7A4E2D")] },
  "Lanark": { label: "Lanark County", feeds: [metroland("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C")] },
  "Renfrew": { label: "Renfrew County", feeds: [metroland("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C")] },
  "Leeds and Grenville": { label: "Leeds and Grenville", feeds: [metroland("InsideOttawaValley", "insideottawavalley.com", "#8A5E9C")] },
  "Parry Sound": { label: "Parry Sound District", feeds: [metroland("ParrySound.com", "parrysound.com", "#3D5A80")] },
  "Timiskaming": { label: "Timiskaming District", feeds: [feed("The Temiskaming Speaker", ["https://northernontario.ca/feed", "https://northernontario.ca/rss"], "#5C7A29")] },
  "Frontenac": { label: "Frontenac County", feeds: [{ ...feed("Kingstonist", ["https://www.kingstonist.com/feed", "https://www.kingstonist.com/rss"], "#A85A2B"), fallback: KINGSTONIST_API }] },
  "Ottawa": { label: "Ottawa", feeds: [{ ...feed("CBC Ottawa", ["https://www.cbc.ca/cmlink/rss-canada-ottawa", "https://www.cbc.ca/webfeed/rss/rss-canada-ottawa"], "#A63D40"), owner: "CBC/Radio-Canada", desk: "ottawa" }] },
};

export const DEFAULT_TOWN = "newmarket";

export function slugify(name) {
  return String(name)
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")   // strip accents
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* Readers who chose a town under the old hand-written registry keep their
   choice: these are the few slugs whose spelling changed, plus Toronto's
   former boroughs, which are not municipalities of their own. */
const ALIASES = {
  "sudbury": "greater-sudbury",
  "bradford": "bradford-west-gwillimbury",
  "scarborough": "toronto",
  "etobicoke": "toronto",
  "north-york": "toronto",
  "east-york": "toronto",
};

// name -> division, built once
const BY_SLUG = new Map();
for (const [name, divisionIndex] of PLACES.places) {
  BY_SLUG.set(slugify(name), { name, division: PLACES.divisions[divisionIndex] });
}

/* Toronto is deliberately not a hometown option. Toronto coverage already has
   its own place tab, fed by the standing source list, so offering it here too
   would give a Toronto reader the same city in two chips side by side.
   A Toronto reader gets no local tab. The Toronto tab is their local tab,
   and choosing Toronto in the picker selects it (see pickerOptions and
   homeTab below). */
const NOT_A_HOMETOWN = new Set(["toronto", "scarborough", "etobicoke", "north-york", "east-york"]);

export function getPlace(slug) {
  const key = ALIASES[slug] || slug;
  return BY_SLUG.get(key) || BY_SLUG.get(DEFAULT_TOWN) || null;
}

/* ---- Folding in the publisher list ----
   publishers.js says which newsroom serves which towns. Here that becomes
   three lookups, from most local to least:

     TOWN_EXTRA   the town's own paper(s)
     AREA_FEEDS   a paper covering a wider area the town sits in
     DIVISION_FEEDS (above), extended below to every census division that
                  a verified newsroom covers ---- */

// Research names don't always match the official ones: en-dashes versus
// hyphens, "Prince Edward County" for Prince Edward, and so on.
const norm = (n) => String(n).toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const OFFICIAL = new Map(PLACES.places.map(([name]) => [norm(name), name]));
// The research's names for places whose official name reads differently.
const NAME_FIXES = {
  "prince edward county": "Prince Edward", "norfolk county": "Norfolk",
  "haliburton": "Dysart et al", "lennox and addington": "Greater Napanee",
  "kemptville (north grenville)": "North Grenville", "dundas (part of hamilton)": "Hamilton",
  "flamborough (hamilton)": "Hamilton", "killaloe, hagarty, richards": "Killaloe, Hagarty and Richards",
  "leeds and thousand islands": "Leeds and the Thousand Islands",
  "northeastern manitoulin": "Northeastern Manitoulin and the Islands",
  "st. charles": "St.-Charles", "north shore": "The North Shore",
  "macdonald, meredith": "Macdonald, Meredith and Aberdeen Additional",
};
for (const [k, v] of Object.entries(NAME_FIXES)) OFFICIAL.set(k, v);
const DIVISION_OF = new Map(PLACES.places.map(([name, d]) => [name, PLACES.divisions[d]]));

export const UNMATCHED_SERVES = [];   // surfaced by the tests, never shown to readers

// A steady colour per newsroom, dark enough for text on the light theme.
function colorFor(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360, sat = 0.5, light = 0.36;
  const k = (n) => (n + hue / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

function toFeed(p) {
  const base = {
    name: p.name,
    color: p.color || colorFor(p.name),
    owner: p.owner || p.ownedBy || null,
    ...(p.note || p.ownedBy ? { note: p.note || `owned by ${p.ownedBy}` } : {}),
    reach: p.serves.length,
    ...(p.paywall ? { paywall: true } : {}),
    ...(p.onlyCategories ? { onlyCategories: p.onlyCategories } : {}),
    ...(p.excludeCategories ? { excludeCategories: p.excludeCategories } : {}),
    ...(p.fallback ? { fallback: p.fallback } : {}),
    ...(p.pages ? { pages: p.pages } : {}),
    ...(p.slow ? { slow: true } : {}),
    ...(p.ownName ? { ownName: true } : {}),
    ...(p.desk ? { desk: p.desk } : {}),
  };
  if (p.village) return { ...villageMedia(p.name, p.village, base.color), ...base, kind: "village" };
  if (p.blox) return { ...metroland(p.name, p.blox, base.color, null, p.owner, p.paywall, p.sections), ...base };
  if (p.wp) return { ...base, kind: "wpjson", api: p.wp.api, categoryId: p.wp.categoryId, category: p.wp.category };
  return { ...base, urls: p.urls, ...(p.kind ? { kind: p.kind } : {}), ...(p.shelfAs ? { shelfAs: p.shelfAs } : {}) };
}

// Two records are the same feed if they would fetch the same thing.
export function feedKey(f) {
  const where = f.kind === "wpjson" ? `${f.api}#${f.categoryId}` : (f.urls || [])[0];
  return `${where}|${(f.onlyCategories || []).join(",")}`;
}

const TOWN_EXTRA = {};
const AREA_FEEDS = {};   // town -> { label, feeds }

for (const p of PUBLISHERS) {
  const f = toFeed(p);
  const narrow = p.serves.length <= 3;
  for (const raw of p.serves) {
    const town = OFFICIAL.get(norm(raw));
    if (!town) { UNMATCHED_SERVES.push(`${p.name}: ${raw}`); continue; }
    if (narrow || town === p.home) {
      (TOWN_EXTRA[town] ||= []).push(f);
    } else {
      const label = p.area || DIVISION_FEEDS[DIVISION_OF.get(town)]?.label || DIVISION_OF.get(town);
      const slot = (AREA_FEEDS[town] ||= { label, feeds: [] });
      slot.feeds.push(f);
    }
  }
}

/* A census division with no regional newsroom yet takes the verified one
   that serves the most of its municipalities; on a tie, the one covering
   more ground overall, since this is the region's paper rather than one
   town's own (Haldimand Press and the Simcoe Reformer each serve one
   municipality of Haldimand-Norfolk; the Reformer is the regional one). */
const DIVISION_LABELS = {
  "Brant": "Brant County", "Bruce": "Bruce County", "Chatham-Kent": "Chatham-Kent",
  "Elgin": "Elgin County", "Essex": "Windsor-Essex", "Grey": "Grey County",
  "Haldimand-Norfolk": "Haldimand-Norfolk", "Haliburton": "Haliburton County",
  "Hastings": "Hastings County", "Huron": "Huron County", "Kawartha Lakes": "Kawartha Lakes",
  "Kenora": "Kenora District", "Lambton": "Lambton County", "Lennox and Addington": "Lennox and Addington",
  "Manitoulin": "Manitoulin Island", "Middlesex": "Middlesex County", "Oxford": "Oxford County",
  "Perth": "Perth County", "Peterborough": "Peterborough County", "Prince Edward": "Prince Edward County",
  "Rainy River": "Rainy River District", "Stormont, Dundas and Glengarry": "Stormont, Dundas and Glengarry",
  "Sudbury": "Sudbury District", "Thunder Bay": "Thunder Bay District",
};
{
  const tally = {};   // division -> Map(feedKey -> { feed, count })
  for (const p of PUBLISHERS) {
    const f = toFeed(p);
    for (const raw of p.serves) {
      const town = OFFICIAL.get(norm(raw));
      if (!town) continue;
      const d = DIVISION_OF.get(town);
      const m = (tally[d] ||= new Map());
      const k = feedKey(f);
      m.set(k, { feed: f, count: (m.get(k)?.count || 0) + 1 });
    }
  }
  for (const [d, m] of Object.entries(tally)) {
    if (DIVISION_FEEDS[d] || d === "Toronto") continue;
    const best = [...m.values()].sort((a, b) => b.count - a.count || (b.feed.reach || 0) - (a.feed.reach || 0))[0];
    if (best) DIVISION_FEEDS[d] = { label: DIVISION_LABELS[d] || d, feeds: [best.feed] };
  }
}

// Most local first, no feed twice, and no more than five. Readers read from
// the archive, so the limit is about the collector's hourly load and a
// reader's very first visit to a town (asked live). Five since Dec 2026, when
// Hamilton gained CBC Hamilton and The Public Record; no other town has five.
const MAX_TOWN_FEEDS = 5;
function mergeFeeds(...lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    const sorted = [...(list || [])].sort((a, b) => (a.reach || 0) - (b.reach || 0));
    for (const f of sorted) {
      const k = feedKey(f);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(f);
    }
  }
  return out.slice(0, MAX_TOWN_FEEDS);
}

function localFor(name) {
  const own = mergeFeeds(TOWN_FEEDS[name], TOWN_EXTRA[name]);
  const area = AREA_FEEDS[name] ? { label: AREA_FEEDS[name].label, feeds: mergeFeeds(AREA_FEEDS[name].feeds) } : null;
  const division = DIVISION_FEEDS[DIVISION_OF.get(name)] || null;
  return { own, area, division };
}

/* What the reader's local tab is called and where its stories come from.

   tier:
     "town"     their own municipality has a newsroom
     "region"   a newsroom covering their area or region, and the tab says so
     "province" no local newsroom yet — there is no local tab at all, which is
                honest, rather than a tab that is always empty */
export function resolveTown(slug) {
  if (NOT_A_HOMETOWN.has(ALIASES[slug] || slug)) {
    return {
      slug: "toronto", townName: "Toronto", label: null,
      tier: "province", hasLocal: false, usingRegion: false,
      regionName: "Toronto", feeds: [], regionFeeds: [],
    };
  }
  const place = getPlace(slug);
  if (!place) return resolveTown(DEFAULT_TOWN);

  const { own, area, division } = localFor(place.name);
  const wider = area || division;
  const regionName = wider?.label || place.division;
  const regionFeeds = wider?.feeds || [];

  if (own.length) {
    return {
      slug: slugify(place.name), townName: place.name, label: place.name,
      tier: "town", hasLocal: true, usingRegion: false,
      regionName, feeds: own, regionFeeds,
    };
  }
  if (wider) {
    return {
      slug: slugify(place.name), townName: place.name, label: wider.label,
      tier: "region", hasLocal: true, usingRegion: true,
      regionName, feeds: wider.feeds, regionFeeds: wider.feeds,
    };
  }
  return {
    slug: slugify(place.name), townName: place.name, label: null,
    tier: "province", hasLocal: false, usingRegion: false,
    regionName, feeds: [], regionFeeds: [],
  };
}

/* The list the picker searches: every municipality in Ontario, each saying
   plainly what it will actually give you. */
export function townOptions() {
  const out = [];
  for (const [name, divisionIndex] of PLACES.places) {
    if (NOT_A_HOMETOWN.has(slugify(name))) continue;   // Toronto has its own tab already
    const divisionName = PLACES.divisions[divisionIndex];
    const { own, area, division } = localFor(name);
    const wider = area || division;
    out.push({
      slug: slugify(name),
      name,
      divisionName,
      tier: own.length ? "town" : wider ? "region" : "province",
      hasOwn: own.length > 0,
      // what the reader will actually read
      sourceName: own.length ? own[0].name : wider ? wider.feeds[0].name : null,
      regionName: wider?.label || divisionName,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export const PLACE_COUNT = PLACES.places.length;

// The chip a reader's town selects: its local tab, or for Toronto, the
// Toronto tab. Null when a town has neither (no newsroom covers it yet).
export function homeTab(town) {
  return town?.label || (town?.slug === "toronto" ? "Toronto" : null);
}

// The Toronto tab's own newsrooms (the standing list's Toronto ones)
export function torontoNewsrooms() {
  return SOURCES.filter((s) => s.place === "Toronto");
}

/* "A, B and C" (or "A, B, C and more"): the newsrooms a town's page
   reads, for its description and its share picture. Toronto's are the
   Toronto tab's. Without the publisher some names carry in brackets. */
export function newsroomList(slug, max = 3) {
  const town = resolveTown(slug);
  const feeds = town.slug === "toronto" ? torontoNewsrooms() : town.feeds;
  const names = [...new Set(feeds.map((f) => f.name.replace(/\s*\([^)]*\)$/, "")))];
  if (names.length <= 1) return names[0] || "";
  const shown = names.slice(0, max);
  const more = names.length > max ? " and more" : "";
  return more ? `${shown.join(", ")}${more}` : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/* What the picker lists, and what gets its own page: every hometown, plus
   Toronto. Toronto isn't a hometown, but plenty of readers live there. So the
   picker offers it, and choosing it selects the Toronto tab, which is their
   local tab. That way it's one chip, not two. */
export function pickerOptions() {
  const names = torontoNewsrooms().map((s) => s.name);
  const toronto = {
    slug: "toronto", name: "Toronto", divisionName: "Toronto",
    tier: "town", hasOwn: true, toronto: true,
    sourceName: names.length > 2 ? `${names.slice(0, 2).join(", ")} and more` : names.join(" and "),
    regionName: "Toronto",
  };
  return [...townOptions(), toronto].sort((a, b) => a.name.localeCompare(b.name));
}

/* ---- Finding a town by typing ----
   The list answers to a town's own name, best match first: the name itself,
   then names that start with what was typed, then names with a word that
   does. It used to look at the region each town sits in as well, all in one
   alphabetical list, so "Ottawa" came fourteenth of sixteen, below towns in
   the Upper Ottawa Valley.

   Next come the towns with a place that matches the same way: "Kanata" finds
   Ottawa. `known` is the lists of those places (KNOWN in communities.js), and
   `via` the one that matched, for the row to name.

   When no town has the name, what was typed may be a region, so its towns
   follow: "Peel" finds Brampton, Caledon and Mississauga, and "Durham" finds
   West Grey, where there's a village of Durham, and then Durham Region's
   towns. `area` is how many are there for their region.

   When nothing starts that way, it looks inside words ("burg"), then without
   the kind of place or the province ("Norfolk County", "Kanata, ON"), then
   for a name one letter away ("St. Catherines"), which `guess` owns up to.

   Accents, periods, hyphens and "Saint" don't matter: "St Catharines",
   "sault saint marie", "orleans" and "niagara on the lake" all work. */
const typed = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").replace(/\b(?:saint|sainte|ste)\b/g, "st").trim();
// Each name is compared at every keystroke, so its typed form is kept
const PLAIN = new Map();
function plain(name) {
  if (!PLAIN.has(name)) PLAIN.set(name, typed(name.replace(/^(?:part of|near) /, "")));
  return PLAIN.get(name);
}
const NAME = 0, STARTS = 1, WORD = 2, INSIDE = 3, NO = 4;
function howClose(name, q) {
  const n = plain(name);
  if (n === q) return NAME;
  if (n.startsWith(q)) return STARTS;
  if (` ${n}`.includes(` ${q}`)) return WORD;
  return n.includes(q) ? INSIDE : NO;
}
const NOT_THE_NAME = /^(?:city|town|township|municipality|village|county) of (?:the )?|(?: (?:county|township|twp|region|municipality|on|ont|ontario|canada))+$/g;

// Is one of these the other with a letter missing, extra, wrong, or swapped with the next?
function oneSlip(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
// What was typed against the start of each word of a name: "stoufville"
const nearly = (name, q) => plain(name).split(" ").some((_, i, words) => {
  const from = words.slice(i).join(" ");
  return [-1, 0, 1].some((d) => oneSlip(q, from.slice(0, q.length + d)));
});

export function searchTowns(options, query, known = []) {
  const q = typed(query);
  if (!q) return { towns: options, area: 0 };
  const found = options.map((town) => {
    // Its best place: the closest name, a well-known one before a hamlet, and
    // one in the town before one near it
    let via = null, rank = Infinity;
    known.forEach((list, tier) => (list[town.name] || []).forEach((place) => {
      const r = howClose(place, q) * known.length + tier + (place.startsWith("near ") ? 0.5 : 0);
      if (r < rank) [via, rank] = [place, r];
    }));
    return { town, own: howClose(town.name, q), via, rank };
  });
  const matching = (limit) => [
    ...found.filter((f) => f.own <= limit).sort((a, b) => a.own - b.own).map((f) => f.town),
    ...found.filter((f) => f.own > limit && f.rank < (limit + 1) * known.length).sort((a, b) => a.rank - b.rank).map((f) => ({ ...f.town, via: f.via })),
  ];
  const towns = matching(WORD);
  if (towns.length && !towns[0].via) return { towns, area: 0 };   // some town has the name
  const near = options.filter((t) => howClose(t.regionName, q) <= WORD && !towns.some((m) => m.slug === t.slug));
  // A region of one town is that town: "Prince Edward County"
  if (towns.length || near.length) return { towns: [...towns, ...near], area: !towns.length && near.length === 1 ? 0 : near.length };
  const inside = matching(INSIDE);
  if (inside.length) return { towns: inside, area: 0 };
  const name = q.replace(NOT_THE_NAME, "");
  if (name && name !== q) return searchTowns(options, name, known);
  if (q.length < 5) return { towns: [], area: 0 };
  const slips = [
    ...options.filter((t) => nearly(t.name, q)),
    ...known.flatMap((list) => options.filter((t) => !nearly(t.name, q)).flatMap((t) => {
      const via = (list[t.name] || []).find((place) => nearly(place, q));
      return via ? [{ ...t, via }] : [];
    })),
  ].filter((t, i, all) => all.findIndex((o) => o.slug === t.slug) === i);
  return { towns: slips, area: 0, guess: slips.length > 0 };
}

/* Who owns the local newsrooms, across the whole province — for the About
   page, so the answer to "who is behind all this" doesn't depend on which
   town the reader happens to have picked. */
export function localOwnership() {
  const byName = new Map();
  const collect = (f) => { if (!byName.has(f.name)) byName.set(f.name, f.owner || null); };
  for (const [name, list] of Object.entries(TOWN_FEEDS)) if (name !== "Toronto") list.forEach(collect);
  for (const list of Object.values(TOWN_EXTRA)) list.forEach(collect);
  for (const a of Object.values(AREA_FEEDS)) a.feeds.forEach(collect);
  // Toronto is left out: it has no local tab (TorontoToday is one of the
  // Toronto newsrooms every reader gets), so counting it here double-counted.
  for (const [name, d] of Object.entries(DIVISION_FEEDS)) if (name !== "Toronto") d.feeds.forEach(collect);
  const byOwner = {};
  let unconfirmed = 0;
  for (const owner of byName.values()) {
    if (owner) byOwner[owner] = (byOwner[owner] || 0) + 1;
    else unconfirmed++;
  }
  return { total: byName.size, byOwner, unconfirmed };
}

/* Every local newsroom, once, for the About page's list: its name, its
   homepage, and whether its stories are subscriber-only. Built from the same
   registry the towns use, so the published list can't drift from what the
   site actually carries. Toronto is left out for the same reason as above. */
export function localNewsrooms() {
  const byName = new Map();
  const home = (f) => {
    try { return new URL((f.urls || [])[0] || f.api).origin; } catch { return null; }
  };
  const collect = (f) => { if (!byName.has(f.name)) byName.set(f.name, { name: f.name, url: home(f), paywall: Boolean(f.paywall), owner: f.owner || null, note: f.note || null }); };
  for (const [name, list] of Object.entries(TOWN_FEEDS)) if (name !== "Toronto") list.forEach(collect);
  for (const list of Object.values(TOWN_EXTRA)) list.forEach(collect);
  for (const a of Object.values(AREA_FEEDS)) a.feeds.forEach(collect);
  for (const [name, d] of Object.entries(DIVISION_FEEDS)) if (name !== "Toronto") d.feeds.forEach(collect);
  return [...byName.values()];
}

/* Exposed so /api/health can check every feed we actually rely on, without
   having to know how towns resolve to publishers. One entry per distinct
   request, so a Durham town section and the Durham regional feed are
   checked separately — they can fail separately. */
export function publisherFeeds(scope) {
  const seen = new Map();
  const add = (label, f) => {
    const k = feedKey(f);
    if (!seen.has(k)) seen.set(k, { ...f, name: `${label} (${f.name})` });
  };
  if (scope !== "region") {
    for (const [town, feeds] of Object.entries(TOWN_FEEDS)) for (const f of feeds) add(town, f);
    for (const [town, feeds] of Object.entries(TOWN_EXTRA)) for (const f of feeds) add(town, f);
  }
  if (scope !== "town") {
    for (const d of Object.values(DIVISION_FEEDS)) for (const f of d.feeds) add(d.label, f);
    for (const a of Object.values(AREA_FEEDS)) for (const f of a.feeds) add(a.label, f);
  }
  return [...seen.values()];
}
