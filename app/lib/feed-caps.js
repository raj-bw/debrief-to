/* ---- How much of each newsroom a reader's page can show ----
   Used by the feed (feed.js), which applies them, and by the archive audit
   (/api/health?shelves=1), which counts the stories they leave out: a
   story past these limits is stored but no reader ever sees it, unless
   another newsroom carried it too (withinDailyLimit). */

// An Ontario or Canada newsroom: at most this many stories a day
export const PER_SOURCE_PER_DAY = 5;
/* The same newsroom in its own tab. The 5 keeps one newsroom from filling the
   page everyone gets; a reader who picks Canada has asked for these. In two
   weeks of December 2026 the 5 hid 66 of the National Observer's 113
   stories, from a tab that showed 56 in the week. Agreed with Raj. */
export const PER_SOURCE_PER_DAY_IN_TAB = 10;
/* A Toronto newsroom. At 5, the Star, CBC Toronto and TorontoToday, which
   run 7 to 9 a day, had 100 of 335 stories hidden in 13 days of December
   2026, and since the newest are kept, 62 of those were the morning's,
   where a paper runs its own reporting. At 8 it's 35, 30 of them the
   morning's. What the limits hide: /api/health?limits=1. */
export const TORONTO_PER_DAY = 8;
/* The reader's own newsroom gets more room: it's what they came for. At 5 a
   day, a busy local paper's morning stories dropped off the page as the
   afternoon's arrived — which read as stories disappearing. */
export const HOME_PER_DAY = 15;
// Crime items: this many a day from the reader's own newsrooms, and as many
// again from everyone else (withinCrimeLimit)
export const BLOTTER_PER_DAY = 2;

// place: a story's sourcePlace ("home" is the reader's own newsroom)
export function dailyLimit(place) {
  return place === "home" ? HOME_PER_DAY : place === "Toronto" ? TORONTO_PER_DAY : PER_SOURCE_PER_DAY;
}

// In its own tab: only the Ontario and Canada newsrooms get more there
export function tabLimit(place) {
  return place === "Ontario" || place === "Canada" ? PER_SOURCE_PER_DAY_IN_TAB : dailyLimit(place);
}

// How far back each view reaches. "This Month" is the last 31 days.
export const RANGE_DAYS = { today: 1, week: 7, month: 31 };

// Day in Toronto time, so "today" means what a reader in Newmarket means by it.
// One formatter, made once: building a new one for every story was a large
// share of the work on a month-long page.
const TORONTO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" });
export function dayKey(iso) {
  const t = new Date(iso);
  return Number.isFinite(t.getTime()) ? TORONTO_DAY.format(t) : "unknown";
}

// A card that stands for more than one newsroom's story
const isShared = (a, inView) => Boolean(a.alsoLinks?.length || (a.republishedLink && inView.has(a.republishedLink)));

/* Each newsroom's newest cards of the day, up to its limit, and every card
   that stands for more than one newsroom's story.

   A shared card carries one newsroom's name, the most local, and used to
   count against that one alone. So a story four newsrooms carried went
   once its lead had five newer ones, and the other three's copies went
   with it, folded inside. On December 24, 2026 that hid 23 to 29 shared
   stories in each of seven towns measured, most of them from the last two
   weeks ("Northlander set to run from Toronto to northern Ontario for first
   time in 14 years", in four newsrooms). A shared card is no one
   newsroom's flood, so it stays. It still counts, so a newsroom gets no
   extra stories of its own from it, and none of its own makes way.

   The same goes for a republished story when the original is folded into
   its card (TorontoToday running Be Giant's): cutting the copy hid the
   original.

   Cards newest first. inView: a Map with every story's link, before the
   stories were folded into cards. limitOf: dailyLimit, or tabLimit. */
export function withinDailyLimit(cards, inView = new Map(), limitOf = dailyLimit) {
  const seen = new Map();
  return cards.filter((a) => {
    const key = a.source + "|" + dayKey(a.pubDate);
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    return n <= limitOf(a.sourcePlace) || isShared(a, inView);
  });
}

/* Crime items, the day's newest two from the town's own newsrooms and the
   newest two from all the others. isCrime is filters.js's isBlotter.

   It was two for the whole page. In 13 days of December 2026 that kept from
   Newmarket's a murder charge in Aurora and a death in a Richmond Hill
   encampment fire, which its own newsroom and one or two others ran, behind
   newer items from Toronto or Labrador. So a town's own don't compete with
   those, and, as above, a card several newsrooms share stays (and counts). */
export function withinCrimeLimit(cards, isCrime, inView = new Map()) {
  const seen = new Map();
  return cards.filter((a) => {
    if (!isCrime(a)) return true;
    const key = (a.sourcePlace === "home" ? "home" : "others") + "|" + dayKey(a.pubDate);
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    return n <= BLOTTER_PER_DAY || isShared(a, inView);
  });
}
