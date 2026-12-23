import { stripHtml } from "./articles";

/* ---- Which meetings the council box lists ----
   Shared by the eSCRIBE and CivicWeb towns (app/api/council) and Toronto
   (toronto-council.js). Times are Toronto's, written "YYYY-MM-DD HH:MM",
   which compare correctly as plain text. */

// Toronto's wall clock at a given moment, "YYYY-MM-DD HH:MM"
const CLOCK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
export function torontoClock(ms = Date.now()) {
  const p = Object.fromEntries(CLOCK.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

/* A meeting stays listed until three hours after it starts. Meetings don't
   say when they end, and one under way still has an agenda worth opening,
   but a meeting held this morning isn't "coming up" tonight, which is how
   the box read until November 2026. A meeting with a date and no time
   (startLocal "YYYY-MM-DD") stays all that day. */
const UNDER_WAY_MS = 3 * 60 * 60 * 1000;
export function notOverYet(startLocal, now = Date.now()) {
  if (!startLocal) return false;
  if (startLocal.length <= 10) return startLocal >= torontoClock(now).slice(0, 10);
  return startLocal >= torontoClock(now - UNDER_WAY_MS);
}

/* What councils file in the calendar that isn't a meeting. In December 2026
   thirty of the 205 calendars read here held some, most often the week's
   mail to council: Barrie's "Circulation List", Guelph's "Information
   Items", Hamilton's "Council's Weekly Correspondence Listing", Sarnia's
   "Non-Agenda Mail", the "Council Information Package" of a dozen towns.
   Also proclamations, notices, minutes, dates only pencilled in ("Council
   Placeholder") and tests of the system ("eSCRIBE Test Meeting"). Some say
   it in the place instead ("... is an information package and not a
   meeting"). A public information centre or session is an open house that
   anyone can go to, so it stays. */
const NOT_A_MEETING = [
  /\binformation (?:package|index|item)/i,
  /\bcorrespondence\b(?!.*\b(?:committee|meeting)\b)/i,
  /\bcirculation list\b/i, /\bnon-agenda mail\b/i,
  /^proclamations?\b/i, /^(?:public )?notice\b/i, /\bmeeting (?:notices|minutes)\b/i, /\btax sale\b/i,
  /\bplaceholder\b/i, /^z?test\b|\b(?:test|mock) meeting\b|\b(?:audio|video) testing\b/i,
];
export const isMeeting = (name, where = "") => !/not a meeting/i.test(where) && !NOT_A_MEETING.some((re) => re.test(name));

/* A name as the box shows it: no code ("Mayor&#39;s"), and no date, which
   stands beside it. CivicWeb writes the date into every name, at either end
   ("20260122 - Council", "Council - 22 Jan 2026") or in the middle ("Special
   Council - 21 Jan 2027 (2027 Budget)"). */
const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
const DATE = `(?:${MON} \\d{1,2}|\\d{1,2} ${MON}),? \\d{4}`;
const DATED = new RegExp(`\\s*[-–—|]\\s*${DATE}(?=\\s*(?:[-–—|(]|$))|\\s+${DATE}\\s*$`, "gi");
export function meetingName(raw) {
  const name = stripHtml(raw);
  return name.replace(/\s*[-–—|]\s*(?:Zoom|Webinar) ID[\sa-z\d]*$/i, "").replace(DATED, "")
    .replace(/^(?:20\d{6}|\d{2} \d{2} 20\d{2})\b/, "").replace(/^[\s–—-]+/, "").trim() || (name && "Meeting");
}

/* Some councils post one meeting twice. Under two wordings at the same time:
   LaSalle's "Inaugural Council Meeting" and "Inaugural Meeting of Council".
   The same start and the same words, give or take "meeting" and "of", is
   one meeting. Or once more for papers added to it: Orillia's "Regular
   Council Meeting - Addendum", Oshawa's "City Council Special Meeting -
   Advance Notice", Muskoka Lakes' "Supplementary Council Agenda". Those go
   when the meeting itself is listed that day, and otherwise stand for it,
   under its name. Of the copies, the one with an agenda is kept; otherwise
   the first. Order is otherwise unchanged. */
const FILLER = new Set(["meeting", "meetings", "of", "the", "and", "a", "for", "to"]);
const words = (name) => String(name || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w)).sort().join(" ");
const ADDED = /\s*[-–—:(]\s*(?:(?:confidential )?addendum(?: \d+| to agenda)?|advance notice|(?:confidential|open session) version)\)?$/i;
const itself = (name) => String(name || "").replace(ADDED, "").replace(/^supplementary (.+) agenda$/i, "$1");
export function withoutRepeats(meetings) {
  const day = (m, name) => `${String(m.start).slice(0, 10)}|${words(name)}`;
  const listed = new Set(meetings.filter((m) => itself(m.name) === m.name).map((m) => day(m, m.name)));
  const all = meetings.filter((m) => itself(m.name) === m.name || !listed.has(day(m, itself(m.name))))
    .map((m) => (itself(m.name) === m.name ? m : { ...m, name: itself(m.name) }));
  const kept = new Map();
  const sameAs = (m) => `${m.start}|${words(m.name)}`;
  for (const m of all) {
    const prev = kept.get(sameAs(m));
    if (!prev || (!prev.agenda && m.agenda)) kept.set(sameAs(m), m);
  }
  return all.filter((m) => kept.get(sameAs(m)) === m);
}
