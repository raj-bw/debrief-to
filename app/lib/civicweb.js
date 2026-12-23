import { notOverYet } from "./meetings";

/* ---- Meetings from a CivicWeb portal ----
   CivicWeb (<town>.civicweb.net) is the other system Ontario councils use
   most. Its calendar page asks its own meeting service for a stretch of
   dates and gets back, for each meeting:

     { Id: 11025, Name: "Work Session - CIAC - Jan 22 2026",
       MeetingDateTime: "2026-01-22 14:00", MeetingLocation: "Utilities ",
       Published: true, ... }

   Times are the town's own, with no zone. Published says whether the agenda
   is out; the meeting's page shows it. The reader asks once per town
   every six hours at most (the CDN keeps the answer), under our own name. */
const AGENT = "DebriefTO/1.0 (+https://debrief.to; free local news reader)";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "2026-01-22 14:00" -> "Thursday, January 22, 2026 @ 2:00 PM", the form
// eSCRIBE uses. Midnight is how a meeting with no time set is stored.
export function spokenTime(local) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(local || "");
  if (!m) return "";
  const [, y, mo, d, h, min] = m;
  const day = DAYS[new Date(Date.UTC(+y, +mo - 1, +d)).getUTCDay()];
  const date = `${day}, ${MONTHS[+mo - 1]} ${+d}, ${y}`;
  if (h === undefined || (h === "00" && min === "00")) return date;
  return `${date} @ ${+h % 12 || 12}:${min} ${+h < 12 ? "AM" : "PM"}`;
}

const ENTITIES = { amp: "&", quot: '"', apos: "'", "#39": "'", nbsp: " " };
const text = (s) => String(s || "")
  .replace(/<[^>]+>/g, " ")
  .replace(/&(amp|quot|apos|#39|nbsp);/g, (_, e) => ENTITIES[e])
  .replace(/\s+/g, " ").trim();

// CivicWeb adds the date to every name ("Council - Jan 22 2026", "Council -
// 22 Jan 2026", "20260122 - Council"); the box shows it beside the name.
const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
const DATE_AT_END = new RegExp(`\\s*[-–—|]\\s*(?:${MON} \\d{1,2}|\\d{1,2} ${MON}),? \\d{4}\\s*$`, "i");
const withoutDate = (name) => name.replace(/\s*[-–—|]\s*Zoom ID[\d\s]*$/i, "").replace(DATE_AT_END, "")
  .replace(/^(?:20\d{6}\s*[-–—]|\d{2} \d{2} 20\d{2})\s*/, "").trim() || name;

export function civicwebMeetings(list, base, now = Date.now()) {
  return (Array.isArray(list) ? list : [])
    .map((m) => {
      const at = String(m?.MeetingDateTime || m?.MeetingDate || "").slice(0, 16).replace("T", " ");
      // A date with no time stays listed all that day (see notOverYet)
      const start = / 00:00$/.test(at) ? at.slice(0, 10) : at;
      const page = m?.Id ? `${base}/Portal/MeetingInformation.aspx?Org=Cal&Id=${encodeURIComponent(m.Id)}` : base;
      return { name: withoutDate(text(m?.Name)), when: spokenTime(start), start, where: text(m?.MeetingLocation), agenda: m?.Published && m?.Id ? page : null, page };
    })
    .filter((m) => m.name && m.when && notOverYet(m.start, now))
    .filter((m) => !/cancel|postponed/i.test(`${m.name} ${m.where}`))
    .sort((a, b) => a.start.localeCompare(b.start));
}

// The raw list between two dates ("YYYY-MM-DD")
export async function fetchCivicWeb(base, from, to) {
  const res = await fetch(`${base}/Services/MeetingsService.svc/meetings?from=${from}&to=${to}&loadall=false`, {
    headers: { Accept: "application/json", "User-Agent": AGENT },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Status code ${res.status}`);
  const data = await res.json();
  // Anything else isn't this service: say so rather than "no meetings"
  if (!Array.isArray(data)) throw new Error("not a meeting list");
  return data;
}
