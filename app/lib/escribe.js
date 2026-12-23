import { stripHtml } from "./articles";
import { spokenTime } from "./civicweb";
import { isMeeting, meetingName, notOverYet } from "./meetings";

/* ---- Meetings from an eSCRIBE portal ----
   eSCRIBE (pub-<town>.escribemeetings.com) is where most Ontario councils
   post their agendas. Its calendar page asks its own service for a stretch
   of dates and gets back, for each meeting:

     { MeetingName: "Council Meeting", StartDate: "2026/09/22 16:00:06",
       Location: "Council Chambers", Description: "...", HasAgenda: true,
       MeetingDocumentLink: [{ Type: "Agenda", Format: "HTML", Url: ... }] }

   Times are Toronto's, with no zone. Midnight is how a meeting with no time
   set is stored (Kitchener's committees, weeks ahead): the box gives its
   date alone, and keeps it all that day. */
export async function fetchEscribe(base, from, to) {
  const res = await fetch(`${base}/MeetingsCalendarView.aspx/GetCalendarMeetings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "User-Agent": "DebriefTO/1.0 (+https://debrief.to; free local news reader)",
    },
    body: JSON.stringify({ calendarStartDate: from, calendarEndDate: to }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Status code ${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.d) ? data.d : [];
}

function agendaLink(base, m) {
  const docs = Array.isArray(m.MeetingDocumentLink) ? m.MeetingDocumentLink : [];
  // The HTML agenda reads properly on a phone; the PDF is the fallback.
  const pick = docs.find((d) => d.Type === "Agenda" && d.Format === "HTML")
    || docs.find((d) => d.Type === "Agenda")
    || null;
  if (!pick?.Url) return null;
  return pick.Url.startsWith("http") ? pick.Url : `${base}${pick.Url.startsWith("/") ? "" : "/"}${pick.Url}`;
}

// "2026/09/22 16:00:06" -> "2026-09-22 16:00"; with no time set, the date
const localStart = (m) => String(m.StartDate || "").slice(0, 16).replace(/\//g, "-").replace(/ 00:00$/, "");

export function escribeMeetings(list, base, now = Date.now()) {
  return list
    .filter((m) => m.StartDate && notOverYet(localStart(m), now))
    .filter((m) => isMeeting(meetingName(m.MeetingName), `${m.Location} ${m.Description}`))
    .filter((m) => !/cancel/i.test(`${m.MeetingName} ${m.Location} ${m.Description}`))
    .sort((a, b) => a.StartDate.localeCompare(b.StartDate))
    .map((m) => ({
      name: meetingName(m.MeetingName),
      when: spokenTime(localStart(m)),          // "Tuesday, September 22, 2026 @ 4:00 PM"
      start: m.StartDate,
      where: stripHtml(String(m.Location || "").replace(/<br\s*\/?>/gi, ", ")),
      agenda: m.HasAgenda ? agendaLink(base, m) : null,
      page: m.Url || base,
    }));
}
