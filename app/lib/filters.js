/* ---- What gets left out, and what gets labelled ----
   Every rule in this file targets the *format* of a post, never its subject.
   Wire copy from somewhere else, sports and entertainment sections, video
   clips, the daily weather post, obituaries, paid placements, a newsroom's own
   fundraising notices: none of these are local reporting. Nothing is ever
   dropped for what it is about or what conclusion it reaches.

   These rules are published on the site's About page, in plain English. If you
   change what is in here, change that page too. ---- */

import { storedAgencyCopy } from "./agency";

// Village Media pipes Canadian Press wire copy through every one of its local
// feeds, so this applies to all of them, in whatever town, and to the two it
// bought (Oakville News, Niagara-on-the-Lake Local).
const WIRE_PATHS = [
  "/beyond-local/", "/national-news/", "/world-news/", "/canada-news/",
  "/ontario-news/", "/national/", "/world/", "/canada/", "/sports-news/",
  "/entertainment-news/", "/business-news/", "/auto-news/", "/lifestyle/",
  // Not wire copy, but not news either. Obituaries and death notices are the
  // biggest single category of non-news on these sites, and running a stranger's
  // funeral notice next to a council story serves nobody.
  "/obituaries/", "/obituary/", "/deaths/", "/in-memoriam/",
  // The "Good morning, Newmarket" roundup: weather and links to stories we
  // already carry, not a story of its own.
  "/good-morning/",
  "/local-entertainment/", "/local-sports/",
  // TorontoToday files the same sections under /local/ instead, and its
  // daily "Things to do in Toronto" lists under /event-update/. Its events
  // guides (/local/events/: "Here's where to watch Christmas film
  // screenings in Toronto") stay, under the Toronto tab: Raj, Dec 2026.
  "/local/sports/", "/local/arts-culture/", "/event-update/",
  // The daily cartoon runs across every Village Media site: a syndicated
  // column, which the About page says is left out.
  "/columns/cartoon-of-the-day/", "/cartoon-of-the-day/",
  // Paid placements dressed as articles
  "/spotlight/", "/local-sponsored/", "/sponsored/", "/classifieds/", "/deals/",
];
// Syndicated features filed under /local-news/, so only the headline gives
// them away. Steve Paikin's weekly podcast runs every Saturday on every
// Village Media site: a syndicated column, like the cartoon above.
const VILLAGE_SYNDICATED_TITLES = [/^the paikin podcast\b/i];

/* Metroland's portals are asked for their news section only (see
   metroland() in towns.js), which is where almost all of this is caught.
   These are the leaks that still get through a section-scoped request:
   syndicated press releases filed under news, real-estate listings, and the
   evergreen "topics" bucket that has not been updated since 2023. Kept
   separate from the Village Media list because the same path fragment means
   different things on different platforms — "/local/" is a wire bucket on
   one and the actual reporting on another. */
const METROLAND_SKIP_PATHS = [
  "/volunteer-opportunities/", "/shopping-and-services/", "/special-features/",
  "/fun-and-games/", "/things-to-do/", "/events/", "/contests/",
  "/business/real-estate/", "/news/topics/",
  "/obituaries/", "/obituary/", "/deaths/", "/sponsored/", "/classifieds/",
  // The Torstar dailies (Spectator, Record, Standard...) share this platform
  // and file Canadian Press copy under news/canada and news/world.
  "/news/canada/", "/news/world/", "/news/national/", "/news/canada-news/", "/news/world-news/",
];

/* The chain's daily notices and round-ups, in every one of its papers: "Durham
   highway closures for planned roadwork on Dec. 28", "Ontario News Today: ...
   plus save on pantry staples", "St. Catharines Today: Brock students blast
   new AI program + Catholic board calls for...", "Top St. Catharines headlines
   this week". They were about 40 of a town's stories in December 2026. The
   Star's own closures are in SKIP_TITLES. */
const METROLAND_SKIP_TITLES = [
  /\bhighway closures for planned roadwork\b/i, /^ontario news (today|this week)\b/i,
  /^[A-Z][\w. '’-]{2,28} Today: .+ \+ /, /^top [\w. -]+ headlines this week\b/i, /\btop 20\d\d online (headlines|stories)\b/i,
];

/* Paid-for announcements arrive through every chain — Metroland files them
   under news, Postmedia under /press-releases/. These words mean the same
   thing on any platform, so this list applies to every source. */
const UNIVERSAL_SKIP_PATHS = [
  "/press-releases/", "/press-release/", "/globenewswire/", "/globe-newswire/",
  "/pr-newswire/", "/prnewswire/", "/business-wire/", "/newsfile/", "/cision/",
  "/newswire/", "/sponsored/", "/sponsored-content/",
  // Obituaries from any newsroom, not only the chains: independents such
  // as Oakville News file them here too (December 2026)
  "/obituaries/", "/obituary/", "/in-memoriam/", "/death-notices/",
];
/* The daily "Good morning, Orillia! Here's today's weather!" post, which
   each site files under its own name: /good-morning/,
   /good-morning-orillia/, /good-morning-thunder-bay/... */
const UNIVERSAL_SKIP_PATH_PATTERNS = [
  /^\/good-morning(?:-[a-z-]+)?\//,
  /* Video clips, livestreams and podcast episodes, filed under a section of
     their own wherever a newsroom carries them: Xtra's /video/, National
     Observer's /podcast/, SooToday's /videos/ (council livestreams), CBC's
     /player/. The same sections the archive audit counts as video or audio
     (audit.js). A written story about a video stays: it is filed as news. */
  /\/(?:player|video|videos|watch|podcasts?|audio|listen)\//,
];
/* Notices a newsroom labels as such in its own feed: the classifieds pages
   of a community paper (the Wellington Advertiser files each death notice,
   "In Memoriam", "Card of Thanks" and birthday notice under one of these),
   paid posts, and contests. Compared in lower case. */
const NOTICE_CATEGORIES = new Set([
  "obituaries", "obituary", "in memoriam", "death notices", "celebration of life",
  "celebrations", "card of thanks", "sponsored", "sponsored content", "advertorial",
  "paid content", "contests", "contest", "giveaways",
]);
export function isNoticeCategory(categories = []) {
  return (categories || []).some((c) => NOTICE_CATEGORIES.has(String(typeof c === "string" ? c : c?._ ?? c?.name ?? "").trim().toLowerCase()));
}

/* Postmedia. Two things to keep out, both matching choices already made.

   Wire copy under /news/national/ and /news/world/, as with Village Media.

   And syndicated columnists. Postmedia runs the same national columnists
   across the chain — including the Toronto Sun's, which this site removed.
   A Sun column appearing under a local paper's name is still a Sun column,
   and dropping the source only to take its columns back through a sister
   paper would quietly undo that decision. Local editorials and letters are
   kept and labelled Opinion; it is the columnists section that goes.

   Sports, arts and lifestyle are left out for the same reason they are left
   out of Village Media: not what readers come here for. */
const POSTMEDIA_SKIP_PATHS = [
  "/news/national/", "/news/world/", "/news/canada/", "/news/ontario-news/",
  "/news/crime/national/", "/opinion/columnists/",
  "/sports/", "/arts-life/", "/entertainment/", "/life/", "/health/", "/travel/",
  "/remembering/", "/obituaries/", "/business/real-estate/",
];
// "WARMINGTON: ...", "LILLEY: ..." — the house style for a syndicated column.
const COLUMN_TITLE = /^[A-Z][A-Z'’.\-]{2,}(?:\s+[A-Z][A-Z'’.\-]{2,})?\s*:/;

/* The radio groups' stations (Vista's "My Stratford Now" and the rest, My
   Broadcasting's "Pembroke Today" and the rest) post their own on-air contests in the news feed, named in title case and
   ending in "Contest" ("Secret Santa Word of the Day Contest"). Their news
   is written in sentence case, so a story about a contest ("...top a strong
   field in tree decorating contest") keeps its small c and stays. Their
   giveaways ("...Giftcard Giveaway!") are caught for every newsroom below. */
const RADIO_GROUPS = ["Vista Radio", "My Broadcasting Corporation"];
const STATION_CONTEST_TITLE = /\bContest!?\s*$/;

/* Words that mean the same thing on any platform. A WordPress independent
   often files everything under a flat date path, so there is no section to
   read — the only signal left is how the newsroom labelled the piece. Kept
   short and unambiguous on purpose: a rule that fires on a real story is
   worse than one that misses a notice. */
const UNIVERSAL_SKIP_TITLES = [
  /^obituar(y|ies)\b/i, /^in memoriam\b/i, /^death notice/i,
  /^in loving memory\b/i, /^celebration of life\b/i,
  /^sponsored\b/i, /^advertorial\b/i, /^paid content\b/i,
  // The daily morning post and the daily events list ("Good morning,
  // Thunder Bay!", "Things to do in Toronto on Dec. 1")
  /^good morning[,!]/i, /^things (to do|happening) in\b/i,
  // Contest entries ("Enter for a chance to win 4 tickets...",
  // "TGIF: Win $100 Gift Card...", "...Ultimate $1000 Giftcard Giveaway!").
  // A story about a contest ("Contest will decide name of subway tunnel")
  // stays.
  /^enter (for a chance )?to win\b/i, /^tgif:\s*win\b/i, /\bgiveaway!\s*$/i,
];

/* A family's death notice filed among the news with nothing to mark it: no
   obituary section, category or headline word (The Temiskaming Speaker's).
   Two things together give it away: the headline is only a person's name
   ("Bernadette ‘Berni’ Norum", "LABELLE, RACHEL"), and the summary is in the
   words families use. Either alone is news: "Eunice Saari passes at 96" is a
   reporter's obituary and stays, and so does a profile headed with a name. */
const NOTICE_WORDS = /\b(passed away (peacefully|suddenly|unexpectedly)|peacefully passed away|surrounded by (the love of )?(his|her|their) (loving )?family|predeceased by|survived by (his|her|their)|loving (wife|husband|mother|father) of)\b/i;
const NAME_PART = /^[("“‘']*(?:(?:nee|née|de|du|van|von|der|la|le|of)|\p{Lu}[\p{L}.'’-]*)[)"”’',.]*$/u;
export function isDeathNotice(title = "", description = "") {
  const words = title.trim().split(/\s+/);
  return words.length >= 2 && words.length <= 8 && words.every((w) => NAME_PART.test(w)) && NOTICE_WORDS.test(description || "");
}

/* Lottery jackpots and winners ("Lotto Max reaches historic $85-million
   jackpot", "Brampton man wins $1M OLG prize"), from every newsroom.
   A headline is left out when it names one of the games, or pairs the
   lottery (or OLG, or a jackpot) with a win, a prize or a draw. A story
   that only involves the lottery is still news and stays: lottery tickets
   stolen in a robbery, OLG's casino plans. */
const LOTTERY_TITLES = [
  [/\b(lotto|lottario|6\/49)\b/i],
  [/\blotter(y|ies)\b/i, /\b(jackpots?|win|wins|won|winners?|winning|prizes?|millionaires?|draws?)\b/i],
  [/\bOLG\b/, /\b(jackpots?|winners?|winning|prizes?|millionaires?|draws?|scratch)\b/i],
  [/\bjackpots?\b/i, /\b(up for grabs|draws?|tickets?)\b/i],
];
export function isLotteryWin(title = "") {
  return LOTTERY_TITLES.some((all) => all.every((re) => re.test(title)));
}

const SKIP_PATHS = {
  // Sports, lifestyle and entertainment aren't what people come here for
  "Toronto Star": ["/sports/", "/life/", "/entertainment/"],
  // Audio and video clips rather than articles; CBC Arts and CBC Sports
  // stories arrive through the same feed
  "CBC Toronto": ["/player/", "/arts/", "/sports/"],
  // Council coverage for other Ontario towns (Barrie, Milton, Springwater...)
  "The Trillium": ["/municipalities-newsletter/"],
  // Sponsored posts ("Publi-t", "Non classé"): all its RSS carried after 5 Sept
  "Seaway News": ["/publi-t/", "/non-classe/", "/advertorials/", "/sponsored-content/"],
  // Its French-language reports; the site is in English
  "APTN News": ["/reportages/"],
};

const SKIP_TITLES = {
  // Toronto Sun was removed as a source in Sept 2026 — too much tabloid copy.
  // This rule stays as a pattern for any future tabloid-style source.
  // Postmedia-style columns: "WARMINGTON: ...", "MANDEL: ..."
  "Toronto Sun": [/^[A-Z][A-Z'’.\-]{2,}(?:\s+[A-Z][A-Z'’.\-]{2,})?\s*:/],
  // The daily weather post, the daily list of highway closures, and the
  // weekly crime maps posted one per neighbourhood ("Where auto thefts in
  // Etobicoke were reported this week"): five in a day filled every place
  // the Star gets on the page.
  "Toronto Star": [/forecast:/i, /^weather:/i, /^toronto highway closures for planned roadwork\b/i, /^where .+ were reported this week\b/i],
  // The daily video newscast
  // ...and its reports, one video to a page ("VIDEO: Region hit with major winter storm")
  "TBNewsWatch": [/^tbt newshour\b/i, /^video:/i],
  // Its French-language daily newscast
  "APTN News": [/^aptn nouvelles\b/i],
  // Ads for its own subscriber events
  "National Observer": [/\bjoin us for a live\b/i, /\bsubscriber-exclusive\b/i],
  // Its daily round-up of its own stories: "News of the day: Last butcher
  // standing, rainy Christmas may loom and more..." (14 in December 2026)
  "London Free Press": [/^news of the day:/i],
  // Recordings of its newscasts ("Grey Bruce Morning News", "Daily News",
  // "News Podcast") and each day's scores and game times: 20 of its 62 posts
  // in the week to December 28
  "Bayshore Broadcasting": [/^grey bruce (?:(?:morning|midday|noon|afternoon|evening|daily|weekend) news|news podcast)\s*(?:for\b|[–—-])/i, /^sports (?:schedule|scoreboard)\s*[–—-]/i, /^(?:scores from|schedule for) [a-z]+day, [a-z]+ \d/i],
  // A list of the day's scores ("Scoreboard, Dec. 28")
  "CK News Today": [/^scoreboard,/i],
  // The weekly e-edition is a link to the whole paper, not a story
  "NewsNow": [/^newsnow e-edition\b/i],
  // Likewise its twice-weekly e-editions, for members only ("The Speaker –
  // December 16, 2026", "The Weekender – December 18, 2026")
  // (sometimes without the dash)
  "The Temiskaming Speaker": [/^the (speaker|weekender)\s*(?:[–—-]\s*)?[a-z]+\.? \d{1,2},? \d{4}\s*$/i],
  // What's in this week's paper, a list of its other headlines
  "The Morrisburg Leader": [/^this week[’']s headlines in the leader\b/i],
  // A realtor's listing on most weekdays, and the day's forecast
  "Kawartha411": [/\bfeature home of the day\b/i, /^(?:[a-z]+ )?weather forecast for the city of kawartha lakes\b/i],
  // Job ads, one page kept at the top
  "Countylive": [/^help wanted\b/i],
  // Event round-ups, and the county's paid "Local Advantage" series
  "kawarthaNOW": [/^(encore|nightlife)NOW\b/i, /^the local advantage\b/i],
  // Daily gas price posts, should one ever be filed as news (their daily
  // events lists are left out everywhere, above)
  "Pembroke Today": [/^looking for the cheapest gas/i],
  "Napanee Today": [/^looking for the cheapest gas/i],
  "Strathroy Today": [/^looking for the cheapest gas/i],
  "Renfrew Today": [/^looking for the cheapest gas/i],
  "Arnprior Today": [/^looking for the cheapest gas/i],
  "Exeter Today": [/^looking for the cheapest gas/i],
};

/* Which individual articles actually need a subscription.
   The Trillium publishes free stories under /news/ and subscriber stories
   under /insider-news/ and /trillium-insiders/, so we can tell them apart
   from the link alone. Toronto Star meters nearly everything, so there the
   label applies to the source as a whole. */
const PAYWALL_PATHS = {
  "The Trillium": ["/insider-news/", "/trillium-insiders/"],
};
const PAYWALL_EVERYTHING = ["Toronto Star"];

export function pathOf(link) {
  return String(link || "").replace(/^https?:\/\/[^/]+/, "").toLowerCase();
}

export function isPaywalled(src, link) {
  if (PAYWALL_EVERYTHING.includes(src.name)) return true;
  // Metered dailies in the town registry carry the flag themselves, for the
  // same reason as the Star: a meter can't be read from a link.
  if (src.paywall === true) return true;
  const paths = PAYWALL_PATHS[src.name] || [];
  return paths.some((p) => pathOf(link).startsWith(p));
}

// Anything matching these is kept but labelled "Opinion"
const OPINION_PATHS = ["/opinion/", "/opinions/", "/commentary/", "/editorial/",
  // A reader's letter is commentary, so it gets the label rather than the axe.
  "/letters-to-the-editor/", "/letters/"];
const OPINION_TITLES = [/^op-?ed\b/i, /^opinion\b/i, /^editorial\b/i, /^analysis\b/i, /^column\b/i, /^letters?( to the editor)?:/i];
// Many small papers' links carry no section, but their categories do
const OPINION_CATEGORIES = ["opinion", "editorial", "editorials", "letters", "letter to the editor", "letters to the editor", "columns", "column", "commentary"];

export function shouldSkip(src, article) {
  const path = pathOf(article.link);
  // Wire copy syndicated into a local site is not local news
  if (src.kind === "village" && WIRE_PATHS.some((p) => path.startsWith(p))) return true;
  if (src.kind === "village" && VILLAGE_SYNDICATED_TITLES.some((re) => re.test(article.title || ""))) return true;
  if (src.kind === "metroland" && METROLAND_SKIP_PATHS.some((p) => path.includes(p))) return true;
  if (src.kind === "metroland" && METROLAND_SKIP_TITLES.some((re) => re.test(article.title || ""))) return true;
  // The Torstar dailies' sports and entertainment, from the same agencies
  if (src.sections && /\/(sports|entertainment)\//.test(path)) return true;
  // Agency copy among the Torstar dailies' and the National Observer's stories
  if (storedAgencyCopy(src, article)) return true;
  if (src.owner === "Postmedia" && POSTMEDIA_SKIP_PATHS.some((p) => path.includes(p))) return true;
  if (src.owner === "Postmedia" && COLUMN_TITLE.test(article.title || "")) return true;
  if (RADIO_GROUPS.includes(src.owner) && STATION_CONTEST_TITLE.test(article.title || "")) return true;
  if (UNIVERSAL_SKIP_PATHS.some((p) => path.includes(p))) return true;
  if (UNIVERSAL_SKIP_PATH_PATTERNS.some((re) => re.test(path))) return true;
  /* A local CBC station keeps only its own desk's stories. Its feed also
     carries other stations' and national stories (an mpox explainer on
     CBC Hamilton), which would read as that town's news, and video clips
     (/player/). Half of CBC Ottawa's was one or the other. */
  if (src.desk && !path.startsWith(`/news/canada/${src.desk}/`)) return true;
  if (UNIVERSAL_SKIP_TITLES.some((re) => re.test(article.title))) return true;
  if (isLotteryWin(article.title)) return true;
  if (isDeathNotice(article.title, article.description)) return true;
  if ((SKIP_PATHS[src.name] || []).some((p) => path.includes(p))) return true;
  if ((SKIP_TITLES[src.name] || []).some((re) => re.test(article.title))) return true;
  return false;
}

export function isOpinion(article, categories = []) {
  const path = pathOf(article.link);
  return OPINION_PATHS.some((p) => path.includes(p)) || OPINION_TITLES.some((re) => re.test(article.title))
    || categories.some((c) => OPINION_CATEGORIES.includes(String(typeof c === "string" ? c : c?._ ?? c?.name ?? "").trim().toLowerCase()));
}


const BLOTTER_PATHS = ["/police-beat/", "/crime/", "/police/"];
const BLOTTER_TITLE = /\b(charged|police say|arrested|homicide|stabb\w+|fatally shot|dead after|body found)\b/i;
export function isBlotter(a) {
  return BLOTTER_PATHS.some((p) => pathOf(a.link).includes(p)) || BLOTTER_TITLE.test(a.title || "");
}

