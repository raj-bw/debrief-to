/* ---- How much of each newsroom a reader's page can show ----
   Used by the feed route, which applies them, and by the archive audit
   (/api/health?shelves=1), which counts the stories they leave out: a
   story past these limits is stored but no reader ever sees it. */

// A Toronto, Ontario or Canada newsroom: at most this many stories a day
export const PER_SOURCE_PER_DAY = 5;
/* The reader's own newsroom gets more room: it's what they came for. At 5 a
   day, a busy local paper's morning stories dropped off the page as the
   afternoon's arrived — which read as stories disappearing. */
export const HOME_PER_DAY = 15;
export const BLOTTER_PER_DAY = 2;

// How far back each view reaches. "This Month" is the last 31 days.
export const RANGE_DAYS = { today: 1, week: 7, month: 31 };
