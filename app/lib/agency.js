import PLACES from "./ontario-places.json";

/* ---- News agency copy ----
   The Canadian Press, The Associated Press and a few others write a story
   once and sell it to many papers, which run it word for word. The About page
   says we leave those out unless they're about Ontario: this site is for what
   each newsroom reports itself.

   Village Media and Postmedia file most of theirs in sections of its own, so
   filters.js tells it by its address. What was left, found in December 2026:

     Any newsroom whose byline says so. Village Media's sites put the day's
     biggest under local news: on December 28, "US launches airstrikes on
     Cuba" was in every one of its towns.

     The Torstar dailies (the St. Catharines Standard, the Record, the
     Examiner...). Asked for "news", they answer with the whole chain's
     agency feed: of the Standard's 100 newest stories on December 28, six
     were about Niagara, and a St. Catharines reader's local tab had Ebola in
     Congo and Texas basketball rankings. So each is asked for its own
     sections only (`sections`, see dailySections in publishers.js). What
     comes back is what the paper lists as its region's, wherever its address
     says it's filed: the Examiner's Kawartha Lakes stories are under plain
     /news/. Those are marked `own`. The stories stored before that, without
     the mark, go by their address, and stay if they're about Ontario.

     The National Observer, which runs the agency's national stories among
     its own. Its feed names the agency on about half of them and only the
     agency's reporter on the rest, but it tells them apart another way: its
     own stories come with a summary and the agency's come without. Of 74
     without one in a month, 11 were looked up, and 10 had run word for word
     on CTV's or CP24's site.

   Postmedia's and CBC's feeds don't say who wrote a story, so there the
   address is all there is. */

// The agency is the author: "The Canadian Press", "Wolfgang Depner The
// Canadian Press". Not its own work alone: a reporter "with files from" one,
// or one it wrote with ("Jeremy Simes, Be Giant and The Canadian Press").
const AGENCIES = "(?:(?:the )?(?:canadian press|associated press)|la presse canadienne|agence france[- ]presse|afp|(?:thomson )?reuters|bloomberg(?: news)?)[\\s.)]*$";
const AGENCY = new RegExp(`(?:^|[\\s,/(–—-])${AGENCIES}`, "i");
const TOGETHER = new RegExp(`^(.+?)[\\s,]+(?:and|&|et) ${AGENCIES}`, "i");
const WITH_FILES = /\bwith (?:a |some )?(?:files?|notes?|reporting) (?:from|by)\b/i;

const bylineOf = (item) => [item?.creator, item?.author, item?.["dc:creator"]].flat().find((x) => typeof x === "string" && x.trim())?.trim() || "";
export function creditedToAgency(item) {
  const by = bylineOf(item);
  if (!AGENCY.test(by) || WITH_FILES.test(by)) return false;
  const others = by.match(TOGETHER)?.[1];
  return !others || AGENCY.test(others);   // "The Canadian Press and The Associated Press"
}

/* ---- Is it about Ontario? ----
   By its address (the section, or the first headline it had, which an editor
   may have shortened since), or a headline or summary that names the
   province, a place in it, or something only Ontario has (the OPP, the 401,
   the LCBO). In doubt it stays: hiding a story about here is worse than
   letting one from elsewhere through.

   A summary's first words don't count: agency stories open with the city
   they were filed from ("TORONTO — "), and half of the national ones are
   filed from Toronto or Ottawa.

   Left out of the places: names that are everyday words or better known
   somewhere else (Athens, London, Hearst), and Ottawa alone, which is nearly
   always the federal government. "London, Ont." and "Ottawa police" count.
   In a town's own paper they all count: there, "Burlington" is this one. */
export const NOT_IN_HEADLINES = new Set(["Ottawa",
  "Alberton", "Armour", "Armstrong", "Athens", "Augusta", "Aurora", "Aylmer", "Baldwin", "Billings", "Brant", "Brighton", "Brock", "Burlington",
  "Calvin", "Cambridge", "Carling", "Casey", "Champlain", "Chatsworth", "Chisholm", "Clearview", "Cobalt", "Cochrane", "Coleman", "Cornwall",
  "Dawson", "Dorion", "Dryden", "Emo", "Erin", "Essa", "Essex", "Faraday", "Gauthier", "Georgina", "Gillies", "Hamilton", "Hanover", "Harley", "Harris",
  "Hawkesbury", "Hearst", "Hilliard", "Hilton", "Hilton Beach", "Horton", "Howick", "Hudson", "Huntsville", "Ignace", "James", "Jocelyn", "Johnson",
  "Joly", "Kearney", "Kerns", "Killarney", "King", "Kingston", "Kingsville", "Laird", "Lakeshore", "LaSalle", "Leamington", "Limerick",
  "Lincoln", "London", "Loyalist", "Marathon", "McDougall", "McGarry", "McKellar", "Midland", "Milton", "Minto", "Mono", "Montague", "Moonbeam",
  "Morley", "Newbury", "Norwich", "O'Connor", "Pelham", "Pembroke", "Perry", "Perth", "Prescott", "Prince", "Prince Edward", "Red Lake",
  "Red Rock", "Renfrew", "Russell", "Ryerson", "Selwyn", "Severn", "Shelburne", "Southgate", "Spanish", "St. Clair", "St. Joseph", "Stratford",
  "Strong", "Tay", "The Nation", "Tiny", "Tweed", "Warwick", "Waterloo", "Wawa", "Wellesley", "Westport", "White River", "Whitestone", "Wilmot",
  "Windsor", "Woodstock"]);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (names) => names.sort((a, b) => b.length - a.length).map(escape).join("|");
const EVERY_PLACE = PLACES.places.map(([name]) => name);
const NAMES = [
  ...EVERY_PLACE.filter((name) => !NOT_IN_HEADLINES.has(name)),
  "Ontario", "Ontarians", "Ont", "GTA", "GTHA", "Golden Horseshoe", "Scarborough", "Etobicoke", "North York", "East York", "Danforth", "Yonge",
  "Sudbury", "Niagara", "Muskoka", "Haliburton", "Kawartha", "Manitoulin", "Algoma", "Temiskaming", "Georgian Bay", "Lake Simcoe", "Algonquin Park",
  "Thousand Islands", "Ring of Fire", "Simcoe County", "Grey-Bruce", "Doug Ford", "Premier Ford", "Ford government", "MPP", "MPPs",
  "OPP", "SIU", "LCBO", "OHIP", "OSAP", "WSIB", "OLG", "TTC", "TDSB", "Metrolinx", "GO Transit", "GO train", "GO trains", "SickKids", "Sunnybrook",
  "Pearson airport", "Toronto Pearson", "Billy Bishop",
];
const HERE = new RegExp([
  `\\b(?:${anyOf(NAMES)})\\b`,
  "\\b[Qq]ueen['’]?s [Pp]ark\\b", "\\b(?:Highway|Hwy\\.?) 4\\d\\d\\b", "\\bQEW\\b",
  // A region's or city's own institutions, where the bare name could be elsewhere
  "\\b(?:Durham|Halton|Peel|York|Waterloo|Hamilton|London|Windsor|Kingston|Cambridge|Burlington|Milton|Ottawa)(?:['’]s)? (?:[Pp]olice|[Rr]egion|[Rr]egional|[Mm]ayor|[Cc]ity [Cc]ouncil|[Hh]ospital|[Mm]an|[Ww]oman|[Tt]een|[Ww]est [Ee]nd|[Ee]ast [Ee]nd|LRT)\\b",
  "\\bin Ottawa\\b",
].join("|"));
const IN_TOWN = new RegExp(`\\b(?:${anyOf(EVERY_PLACE.filter((name) => name !== "Ottawa"))})\\b`);
const ADDRESS = /[/-](?:ontario|toronto)[/-]|\/(?:provincial|gta|police-beat|crime-emergency-services)\//;
const FILED_FROM = /^\s*[A-Z][A-Z .,'’()/-]{2,60}(?:\([A-Za-z ]+\)\s*)?[—–-]+\s*/;
const pathOf = (link) => String(link || "").replace(/^https?:\/\/[^/]+/, "").toLowerCase();

// inTown: the story is in a town's own paper
export function aboutOntario(article, inTown = false) {
  const title = article.title || "", summary = String(article.description || "").replace(FILED_FROM, "");
  return ADDRESS.test(pathOf(article.link)) || HERE.test(title) || HERE.test(summary) || (inTown && IN_TOWN.test(title));
}

// A daily that is asked for its own sections: is this story filed in one?
function inOwnSections(src, link) {
  const path = pathOf(link);
  return src.sections.some((s) => path.includes(`/${s}/`));
}

/* ---- Reading a feed ----
   agencyReader(src, items) looks at the whole feed once, then answers for
   each story: "copy" (an agency's, and not about Ontario: leave it out),
   "own" (a reader should get it, though by its address or for want of a
   summary it could pass for an agency's: say so, since once stored the
   byline, the section it was asked for by and half the summary are gone) or
   null (nothing to add).

   Two things keep the National Observer's rule from hiding its own work. A
   writer who has a story with a summary in the same feed is taken to be its
   own. And if most of the feed has lost its summaries, they no longer tell
   anything, so nothing is left out for lacking one. */
const NEWS = /\/news\//;
const hasSummary = (item) => Boolean(String(item?.contentSnippet || item?.content || item?.description || "").trim());

export function agencyReader(src, items) {
  const list = items || [];
  const withSummary = src.agencyHasNoSummary ? list.filter(hasSummary) : [];
  const telling = withSummary.length > 0 && withSummary.length >= list.length / 4;
  const writers = new Set(withSummary.map(bylineOf).filter(Boolean));
  // The dailies' feeds are the agency's own list, so there "London" is London, England
  const inTown = !src.shared && !src.sections;
  return (item, article) => {
    const credited = creditedToAgency(item);
    if (credited && !aboutOntario(article, inTown)) return "copy";
    if (src.sections) return inOwnSections(src, article.link) ? null : "own";
    if (credited || !src.agencyHasNoSummary || hasSummary(item) || !NEWS.test(pathOf(article.link))) return null;
    if (!telling || writers.has(bylineOf(item))) return "own";
    return aboutOntario(article) ? null : "copy";
  };
}

// The same, for a story already stored: no byline any more, so what it has
export function storedAgencyCopy(src, article) {
  if (article.own || (!src.sections && !src.agencyHasNoSummary)) return false;
  const suspect = src.sections ? !inOwnSections(src, article.link) : !article.description && NEWS.test(pathOf(article.link));
  return suspect && !aboutOntario(article);
}
