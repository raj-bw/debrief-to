import { buildFeed } from "./feed";
import { archiveEnabled } from "./archive";
import { DEFAULT_TOWN, homeTab } from "./towns";

/* ---- The stories a page arrives with ----
   The front page and each town's page are drawn on the server with their
   first stories already in them, so a phone shows news before any script
   has run, and a search engine reading the page finds the headlines rather
   than grey placeholders. The page is rebuilt every few minutes (see
   `revalidate` in app/page.js and app/[town]/page.js), and the browser
   still asks /api/feed for the full, current list as soon as it starts.

   What's drawn is the view a first-time visitor gets: This Week, and on a
   town's page that town's tab (unfiltered on the front page). Only the
   first INITIAL_COUNT stories, newest first, exactly as the page would
   order and filter them; the rest arrive with the full list.

   Archive only (buildFeed's archiveOnly): drawing the pages, which search
   engines fetch too, never asks a publisher and never puts a town into
   collection. Anything that goes wrong gives null, and the page then
   starts with its placeholders as it always did. ---- */

export const INITIAL_COUNT = 30;
const WEEK_MS = 7 * 86400000;

export async function initialFeed(pageTown = null) {
  if (!archiveEnabled()) return null;
  try {
    const { body, archiveOk } = await buildFeed({ townSlug: pageTown || DEFAULT_TOWN, rangeKey: "week", archiveOnly: true });
    if (!archiveOk || !body?.articles?.length) return null;
    const now = Date.now();
    // The tab a town's page opens on: the town's own, or its region's when
    // that's what the town's tab is showing this week, or Toronto's
    const chip = pageTown ? homeTab(body.town) : null;
    const time = (a) => new Date(a.pubDate).getTime();
    const onTab = body.articles
      .slice()
      .sort((a, b) => time(b) - time(a))      // the order the page shows (stable, as there)
      .filter((a) => !chip || (a.places || []).includes(chip));
    const thisWeek = onTab.filter((a) => time(a) >= now - WEEK_MS);
    // Nothing this week: the last stories there are, as the page does (showingFallback)
    const articles = (thisWeek.length ? thisWeek : onTab).slice(0, INITIAL_COUNT);
    if (!articles.length) return null;
    return {
      articles,
      fetchedAt: body.fetchedAt,
      // The moment the page was drawn: the browser draws its first frame as
      // of this moment too ("5h ago"), so it matches the page exactly
      renderedAt: new Date(now).toISOString(),
      town: body.town,
      chip,
      archive: body.archive,
    };
  } catch (err) {
    console.warn("[debrief.to] initial stories failed:", err?.message);
    return null;
  }
}
