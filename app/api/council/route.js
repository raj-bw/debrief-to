import { resolveTown } from "../../lib/towns";
import { councilSource, ESCRIBE, CIVICWEB } from "../../lib/councils";
import { fetchCivicWeb, civicwebMeetings } from "../../lib/civicweb";
import { fetchEscribe, escribeMeetings } from "../../lib/escribe";
import { takeTurn } from "../../lib/archive";
import { torontoMeetings, torontoSourceCheck, TORONTO_PORTAL } from "../../lib/toronto-council";
import { stripHtml } from "../../lib/articles";
import { isMeeting, meetingName, torontoClock, withoutRepeats } from "../../lib/meetings";

/* ---- Coming up at council ----
   The next few weeks of meetings for the reader's own municipality, with a
   link to each agenda. Read from the town's eSCRIBE or CivicWeb portal, which is
   where most Ontario councils publish the agendas they're required to post before they
   meet.

   This is not news and isn't shown as news: it sits in its own box, marked
   as the town's official record, and never enters the story feed. What it
   adds is the thing local reporting usually can't cover in full — every
   committee, every week, including the ones no reporter attends.

     /api/council?town=newmarket

   `checkedAt` is when the portal was actually read. It is only present when
   the read succeeded, so "no meetings" is never said on the strength of a
   portal that didn't answer, and the page can say how fresh the answer is
   (the CDN may serve it for a while after). ---- */

export const dynamic = "force-dynamic";

// Agendas change rarely and councils meet weekly at most, so an hour is plenty.
const CDN_CACHE = "public, s-maxage=3600, stale-while-revalidate=7200";
// CivicWeb would rather not be read by machines (see councils.js): less often
const CDN_CACHE_CIVICWEB = "public, s-maxage=21600, stale-while-revalidate=21600";
const DAYS_AHEAD = 21;
const MAX_MEETINGS = 6;

const ymd = (d) => d.toISOString().slice(0, 10);

/* ---- Are the portals still there, and still the right place? ----
   /api/council?check=civicweb&offset=0 (or check=escribe) reads twenty
   portals at a time, four months back and two ahead, and lists what each
   holds: how many meetings, the newest, and where they are held. The
   places are how a portal is told from its namesake elsewhere (Cochrane,
   Alberta). With &names=1 it also lists, for each, the names the box would
   show and those it leaves out as not meetings (see isMeeting). Read-only,
   and no more than one batch every 20 seconds. */
const CHECK_BATCH = 20;
const tally = (names) => [...names.reduce((t, n) => t.set(n, (t.get(n) || 0) + 1), new Map())].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n));
async function checkPortals(system, offset, withNames) {
  const names = Object.keys(system === "escribe" ? ESCRIBE : CIVICWEB);
  const from = ymd(new Date(Date.now() - 120 * 86400000));
  const to = ymd(new Date(Date.now() + 60 * 86400000));
  const today = ymd(new Date());
  const portals = await Promise.all(names.slice(offset, offset + CHECK_BATCH).map(async (town) => {
    const { base } = councilSource(town);
    try {
      const raw = system === "escribe" ? await fetchEscribe(base, from, to) : await fetchCivicWeb(base, from, to);
      const rows = raw.map((m) => (system === "escribe"
        ? { name: m.MeetingName, at: String(m.StartDate || "").slice(0, 16).replace(/\//g, "-"), where: m.Location, note: m.Description, out: Boolean(m.HasAgenda) }
        : { name: m.Name, at: String(m.MeetingDateTime || m.MeetingDate || ""), where: m.MeetingLocation, out: Boolean(m.Published) }))
        .sort((a, b) => a.at.localeCompare(b.at));
      return {
        town, portal: base, meetings: rows.length,
        withAgenda: rows.filter((r) => r.out).length,
        ahead: rows.filter((r) => r.at >= today).length,
        newest: rows.length ? `${rows.at(-1).at} ${stripHtml(rows.at(-1).name)}` : null,
        places: [...new Set(rows.map((r) => stripHtml(r.where)).filter(Boolean))].slice(0, 4),
        ...(withNames ? {
          shown: tally(withoutRepeats(system === "escribe" ? escribeMeetings(raw, base, 0) : civicwebMeetings(raw, base, 0)).map((m) => m.name)),
          leftOut: tally(rows.map((r) => ({ ...r, name: meetingName(r.name) })).filter((r) => !isMeeting(r.name, `${r.where} ${r.note || ""}`)).map((r) => r.name)),
        } : {}),
      };
    } catch (err) {
      return { town, portal: base, error: err?.message };
    }
  }));
  // What the platform asks of automated readers, for whoever runs the check
  const robots = portals.length ? await fetch(`${portals[0].portal}/robots.txt`, { signal: AbortSignal.timeout(5000) })
    .then(async (r) => `${r.status} ${(await r.text()).slice(0, 400)}`).catch((err) => err?.message) : null;
  return { system, offset, of: names.length, robots, next: offset + CHECK_BATCH < names.length ? offset + CHECK_BATCH : null, portals };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const check = searchParams.get("check");
  if (check === "civicweb" || check === "escribe") {
    if (!(await takeTurn("council-check", 20000))) {
      return Response.json({ ok: false, error: "A check ran in the last 20 seconds. Try again shortly." }, { status: 429, headers: { "Retry-After": "20", "Cache-Control": "no-store" } });
    }
    return Response.json(await checkPortals(check, Math.max(0, Number(searchParams.get("offset")) || 0), searchParams.get("names") === "1"), { headers: { "Cache-Control": "no-store" } });
  }
  const town = resolveTown(searchParams.get("town") || "");
  const source = councilSource(town.townName);
  const base = source?.base;

  /* Toronto runs its own system (TMMIS) rather than eSCRIBE. */
  if (town.townName === "Toronto") {
    // ?check=1: what the City's Open Data portal holds (read-only)
    if (searchParams.get("check") === "1") {
      const report = await torontoSourceCheck().catch((err) => ({ error: err?.message }));
      return Response.json(report, { headers: { "Cache-Control": "no-store" } });
    }
    try {
      const meetings = await torontoMeetings({ daysAhead: DAYS_AHEAD, max: MAX_MEETINGS });
      return Response.json({ town: "Toronto", available: true, portal: TORONTO_PORTAL, meetings, checkedAt: new Date().toISOString() },
        { headers: { "Cache-Control": "public, max-age=0", "Vercel-CDN-Cache-Control": CDN_CACHE } });
    } catch (err) {
      // `note` is shown to readers in place of the meetings (see page.js)
      return Response.json({ town: "Toronto", available: true, portal: TORONTO_PORTAL, meetings: [], error: err?.message, ...(err?.stale ? { note: err.message } : {}) },
        { headers: { "Cache-Control": "no-store" } });
    }
  }

  if (!base) {
    return Response.json({ town: town.townName, available: false, meetings: [] },
      { headers: { "Cache-Control": "public, max-age=0", "Vercel-CDN-Cache-Control": CDN_CACHE } });
  }

  try {
    // Today in Toronto: the server's own date is already tomorrow in the evening
    const from = torontoClock().slice(0, 10);
    const to = ymd(new Date(Date.now() + DAYS_AHEAD * 86400000));
    const upcoming = source.system === "civicweb"
      ? civicwebMeetings(await fetchCivicWeb(base, from, to), base)
      : escribeMeetings(await fetchEscribe(base, from, to), base);
    const meetings = withoutRepeats(upcoming).slice(0, MAX_MEETINGS);

    return Response.json({ town: town.townName, available: true, portal: base, meetings, checkedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "public, max-age=0", "Vercel-CDN-Cache-Control": source.system === "civicweb" ? CDN_CACHE_CIVICWEB : CDN_CACHE } });
  } catch (err) {
    // A portal that doesn't answer just means no box today; don't cache that.
    return Response.json({ town: town.townName, available: true, portal: base, meetings: [], error: err?.message },
      { headers: { "Cache-Control": "no-store" } });
  }
}
